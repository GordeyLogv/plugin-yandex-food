# Корзина

Проверено 2026-12-14, веб-версия 26.53.5. Гипотеза `GET /api/v2/cart` мёртва: 405
на GET/POST/PUT/HEAD, жив только `DELETE`. Чтение корзины — пара POST-маршрутов.

## Чтение списка корзин — POST /eats/v1/cart/v2/multi-carts

- **Назначение**: все корзины пользователя (шапка «Корзины · N»); провоцируется
  загрузкой любой страницы.
- **Query**: `longitude`, `latitude`, `screen` (`catalog|menu|cart|checkout`),
  `shippingType=delivery`, `autoTranslate=false`,
  `plus_subscription_toggle_state=false`, `combo_subscription_toggle_state=false`.
- **Тело**: `{"need_items_icons": true}`.
- **Заголовки**: `content-type: application/json;charset=UTF-8`, куки.
- **Ответ 200**:
  `{ carts: [{ cart_id: uuid, place_slug, place_name, place_business,
  items: [{ id, item_id: string, quantity, item_picture_uri, public_id }],
  items_cost_decimal, items_cost_template, promo_subtotal_decimal,
  promo_subtotal_template, delivery_time: {min, max},
  place_icon: {dark, light},
  country: {code, id, currency: {code, sign, template, text}} }],
  title, subtitle }`.
  `title`/`subtitle` появляются при >1 корзины («Слишком много корзин»).
- **Гость**: `200`, `carts: []` — кодом ответа не различается.

## Полная корзина заведения — POST /eats/v1/cart/v2/full-carts

- **Назначение**: корзина одного заведения с ценами, скидками и тарифами;
  провоцируется открытием заведения или страницы корзины/чекаута.
- **Query**: те же 6 параметров + `is_delivery_without_address=false` +
  `placeSlug=<slug заведения>` (slug из каталога, не brand-slug из URL
  `/r/mandarin_lapsha_i_utki` → `placeSlug=mandarin_3vgln`).
- **Тело**: `{}`.
- **Ответ 200**: `{ cart: {...}, cart_places_list: [{is_chosen_place, place_slug,
  place_name, place_business, place_icon, summary_snippet,
  is_delivery_without_address_available}] }`.
- **Ключевые поля `cart`**: `id` (uuid), `place_slug`, `items[]` (`id` — id позиции,
  `item_id`, `item_uid`, `public_id`, `name`, `price`/`decimal_price`,
  `promo_price`, `subtotal`, `quantity`, `item_options[]`, `place_menu_item`),
  `total`/`subtotal` (рубли, не копейки), `decimal_total`/`decimal_subtotal`,
  `delivery_fee`/`decimal_delivery_fee`, `discount`, `discount_promo`,
  `charges[]`, `promos[]`, `combos[]`,
  `requirements {min_order_cost, decimal_min_order_cost, violated_constraints[]}`,
  `place {slug, brand_slug, name, address, available, unavailable_reason}`,
  `delivery_time {min, max, unit}`, `available_time_picker`,
  `cutlery`, `revision` (int), `updated_at`, `shipping_type`, `footer`,
  `cart_screen_total`.
- **Гость**: `200`, тот же скелет с пустым списком; закрытое заведение — всё равно
  `200` с `available: false`.

## Мутации

- **Добавить блюдо** — `POST /api/v1/cart`, query: базовые 6 + `soft_multi=true` +
  `is_delivery_without_address=false` (без `placeSlug` — заведение в теле).
  Тело: `{"quantity": 1, "place_slug": "mandarin_3vgln",
  "place_business": "restaurant", "item_options": [], "item_id": 3042356402}`.
  Ответ 200: `{item_id, id, cart: {...}}`; дополнительный заголовок ответа —
  `x-eats-session`. Работает и без кук: гостевая корзина привязана к
  `x-device-id`/`x-client-session`.
- **Изменить количество** — `PUT /api/v1/cart/{position_id}`, query: как у POST +
  `placeSlug`. Тело: `{"quantity": 2, "item_options": []}`. Ответ 200:
  `{cart: {...}}`, `cart.revision` инкрементируется. `position_id` — числовой `id`
  позиции из корзины, не `item_id` блюда.
- **Удалить позицию** — `DELETE /api/v1/cart/{position_id}`, query: как у PUT.
  Ответ 200: `{cart: {items: []}}`.

## Очистить корзину — DELETE /api/v2/cart

- **Query**: `soft_multi=true` + базовые 6 + `is_delivery_without_address=false` +
  `placeSlug=<slug>`.
- **Ответ**: `204`, без тела; корзина исчезает из `multi-carts`.
- Без `placeSlug` — no-op с тем же `204`.

## Легаси — GET /api/v1/cart

- `200` с плоским объектом корзины (ключи как `cart` из `full-carts`, но без `id`,
  `place`, `footer`).
- Возвращает пустую корзину даже когда v2-корзина наполнена — для чтения не
  использовать.

## Сессия и авторизация

- Корзины — на куках (`Session_id`, HttpOnly). Гость получает `200` с пустыми
  корзинами, поэтому по коду ответа активность сессии не проверить.
- Проверка сессии — `GET /api/v3/user/addresses`, см. `auth.md`.
- `place_slug` URL-страницы (`/r/<brand_slug>`) и `placeSlug` API различаются;
  маппинг — `GET /eats/v1/eats-catalog/v2/brand/place?brand_slug=…` (см.
  `search.md`).
