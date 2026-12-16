# Поиск и каталог — маршруты

Общее: база `https://eda.yandex.ru` (кроме suggest — `https://suggest-multi.yandex.net`).
Все четыре маршрута работают БЕЗ авторизации (переиграны с credentials: omit → 200).
Кука Session_id не требуется ни одному из них. Координаты — текущий адрес профиля.

## GET https://suggest-multi.yandex.net/eats-suggest

Подсказки при вводе. Query:
- `search_text=шаурма` — текущий текст;
- `lat=55.75858`, `lon=37.61565` — имена именно lat/lon;
- `business_type=all`.

Ответ: `{ suggest: [{ search_text: "шаурма с курицей", show_text: "с курицей" }] }`.

## POST /eats/v1/full-text-search/v1/search

Выдача поиска. `content-type: application/json`. Тело:

    {
      "text": "шаурма",
      "filters": [],
      "location": {"longitude": 37.61565, "latitude": 55.75858},
      "pagination": {"context": "<из ответа предыдущей страницы, base64>"}  // стр. 2+
    }

Ответ — layout: `header.text`, `blocks[]` типа `filters` и `places`,
`currency`, `pagination.context` (курсор следующей страницы, absent → последняя).
`blocks[type=places].payload` — объект с ключами "0".."19" (по 20 на страницу).
В части ответов `payload` приходит массивом, а не объектом — это расхождение
наблюдалось в research 2026-12-16; клиент должен поддерживать обе формы.

Item заведения:
- `slug` — placeSlug; `brand.slug` — brand-slug URL `/r/<brand_slug>`;
- `title`, `business`, `available`, `available_to` (ISO), `picture.url`;
- `delivery.text` ("35 – 45 мин"), `price_category.title` ("₽₽"), `tags[].title`;
- `chips[].payload.text.value` — промо-тексты («-400₽ на первый заказ»,
  «Бесплатная доставка»), только текст, без чисел;
- рейтинг строкой в `lower_meta[].payload.text.value` ("4.8 (271)");
- `items[]` — блюда под запрос: `id`(string), `title`, `price`("715 ₽"),
  `decimal_price`, `decimal_old_price`, `price_discount_value` (скидка блюда),
  `weight`("320 г"), `parent_category_id`, `public_id`, `gallery[].url`;
- `link.web` = "/r/<brand_slug>?placeSlug=<slug>".

Известные quickfilter slug'ы: search_rating_4_5/4_7/4_9, search_top_rating,
search_ultima, search_restaurant, search_shop, search_less_40_min, search_no_surge.
Формат непустого `filters[]` не подтверждён.

## GET /eats/v1/eats-catalog/v2/brand/place

Маппинг brand_slug → placeSlug и карточка. Query:
`brand_slug=mr_livanec&latitude=55.75858&longitude=37.61565` (координаты адреса
доставки). `region_id` опционален и игнорируется: точка выбирается по
координатам (проверено None/1/2/225 — ответ идентичен, 2026-12-15).

placeSlug: `payload.foundPlace.place.slug` (подтверждено: mr_livanec, id 2359357).
Регион: `payload.foundPlace.place.regionSlug` ("moscow"|"spb"|…).
Полезное: `place.name/rating(number)/ratingCount/minimalOrderPrice`,
`locationParams.available/availableNow/distance/travelTime/deliveryTime`.
Экономика доставки и промо: `deliveryThresholds`, `small_order_fee`,
`service_fee`, `promos` — см. [delivery.md](delivery.md).

## GET /api/v2/menu/retrieve/{placeSlug}

Полное меню за раз. Query: `latitude=…&longitude=…&autoTranslate=false`.
Переключение категорий в UI — клиентское, запросов не генерирует.

Заголовок `x-device-id: <любое непустое значение>` — обязателен для КБЖУ: без
него 200 и меню без `nutrients_detailed` вовсе; формат значения сервером не
проверяется (проверено 2026-12-15: реальный deviceId из `eda_web`, случайный,
мусор — КБЖУ есть). DeviceId можно генерировать самому; навигация на сайт не
нужна — сервер `eda_web` не выдаёт.

Ответ: `payload.categories[]` — реальные категории меню:
`{ id: number, name, available, categories[] (вложенные подкатегории), items[], items_count }`.
`dynamicId` у реальной категории нет. Синтетическая секция имеет вид
`{ dynamicId: "for_you", name, items[], items_count }` и не имеет `id`.
Item: `id`(number!), `name`, `description`, `price`(number), `decimalPrice`(string),
`weight`("260 г"), `measure:{value, measure_unit}`, `available`, `inStock`,
`picture:{uri, ratio, avatarnica_identity}`, `publicId`(uuid), `adult`,
`optionsGroups[]`, `promoTypes[]`, `badges[]`, `menu_feedback_rating.text`("100% (14)").

`items[].parent_category_id` — строка, равная `String(category.id)` реальной
категории меню, в которой лежит блюдо (не `dynamicId`). Подтверждено 6/6
сопоставлений по `publicId` (2026-12-16).

У магазинов `GET /api/v2/menu/retrieve/{placeSlug}` возвращает пустое меню, а
`items[].parent_category_id` в выдаче поиска равен `""`. Меню магазина
запрашивается отдельно: `POST /api/v2/menu/goods`.

КБЖУ: `nutrients_detailed: { calories|proteins|fats|carbohydrates:
{ name, value (строка), unit }, description: { value } }` — значения на 100 г,
а не на порцию. Отсутствует у комбо-наборов — это норма, не сбой обогащения.
`description.value` — пометка «На 100 г по открытым данным для подобных блюд».
Проверено: 32/43 блюд (top_shaurma_dqboz, Москва), 43/59 (СПб).

Внимание: id блюда в меню — number, в выдаче поиска — string; для сопоставления
используется `publicId`/`public_id` (uuid).
