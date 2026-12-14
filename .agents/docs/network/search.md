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

Item заведения:
- `slug` — placeSlug; `brand.slug` — brand-slug URL `/r/<brand_slug>`;
- `title`, `business`, `available`, `available_to` (ISO), `picture.url`;
- `delivery.text` ("35 – 45 мин"), `price_category.title` ("₽₽"), `tags[].title`;
- рейтинг строкой в `lower_meta[].payload.text.value` ("4.8 (271)");
- `items[]` — блюда под запрос: `id`(string), `title`, `price`("715 ₽"),
  `weight`("320 г"), `parent_category_id`, `public_id`, `gallery[].url`;
- `link.web` = "/r/<brand_slug>?placeSlug=<slug>".

Известные quickfilter slug'ы: search_rating_4_5/4_7/4_9, search_top_rating,
search_ultima, search_restaurant, search_shop, search_less_40_min, search_no_surge.
Формат непустого `filters[]` не подтверждён.

## GET /eats/v1/eats-catalog/v2/brand/place

Маппинг brand_slug → placeSlug и карточка. Query:
`brand_slug=mr_livanec&latitude=55.75858&longitude=37.61565&region_id=1` (1 = Москва).

placeSlug: `payload.foundPlace.place.slug` (подтверждено: mr_livanec, id 2359357).
Полезное: `place.name/rating(number)/ratingCount/minimalOrderPrice`,
`locationParams.available/availableNow/distance/travelTime/deliveryTime`.

## GET /api/v2/menu/retrieve/{placeSlug}

Полное меню за раз. Query: `latitude=…&longitude=…&autoTranslate=false`.
Переключение категорий в UI — клиентское, запросов не генерирует.

Ответ: `payload.categories[]`: `{ name, available, dynamicId, items_count, items[] }`.
Item: `id`(number!), `name`, `description`, `price`(number), `decimalPrice`(string),
`weight`("260 г"), `measure:{value, measure_unit}`, `available`, `inStock`,
`picture:{uri, ratio, avatarnica_identity}`, `publicId`(uuid), `adult`,
`optionsGroups[]`, `promoTypes[]`, `menu_feedback_rating.text`("100% (14)").

Внимание: id блюда в меню — number, в выдаче поиска — string; нормализовать в адаптере.
