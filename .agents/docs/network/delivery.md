# Экономика доставки и промо

Проверено 2026-12-15, веб 26.53.5. Координаты в запросе = адрес доставки;
все тарифы зависят от них. Единицы денег — РУБЛИ (number + decimal-строки).

## Источник №1: GET /eats/v1/eats-catalog/v2/brand/place (без auth)

`payload.foundPlace.place`:
- `minimalOrderPrice` (number, ₽) — минимальный заказ; часто 0 при наличии
  `small_order_fee: [{amount: "30", threshold: "500"}]` — сбор за заказ < 500 ₽;
- `deliveryThresholds: [{orderPrice: {min, max|null, decimalMin, decimalMax},
  deliveryCost, decimalDeliveryCost, name}]` — кривая стоимости доставки:
  до 599 → 89 ₽ (auth) / 119 ₽ (гость), от 600 → 0 ₽. Порог бесплатной
  доставки = `orderPrice.min` ступени с `deliveryCost: 0`;
- `deliveryConditions` — текст («Бесплатно при заказе от 600 ₽»);
- `weightThresholds[]` — надбавки за вес (граммы);
- `service_fee {title, amount: "от 29"}`;
- `promos[] {id, name, description, type.name}` + `promoTypes[]`;
  `isPromoAvailable`, `minimalDeliveryCost`, `previewDeliveryFee`;
- `locationParams.deliveryTime {min, max}` (мин), `…deliveryInfo.delivery.surge`,
  `surge.deliveryFee`.

## Источник №2: POST /eats/v1/cart/v2/full-carts (тело `{}`, без auth)

Для НЕпустой корзины — фактическая экономика (только чтение, корзина не меняется):
- `delivery_fee` / `decimal_delivery_fee` — итоговая стоимость (может быть 0 при
  промо, зачёркнутая цена в `footer.reward_banner.name.text` как HTML-строка,
  там же `…/delivery_terms?…` divkit-URL с `sf_min/sf_max`);
- `requirements {min_order_cost, decimal_min_order_cost, violated_constraints[]}`;
- `promos[] {name,…}`, `promo_items[] {name, amount, decimal_amount, type}`,
  `discount`, `discount_promo` (у наблюдённой корзины = 0, скидка «вшита»
  в `items[].promo_subtotal`, `total < subtotal`);
- `charges[] {type: "delivery", title, cost}` (cost — template-строка);
- `items[] {decimal_price, promo_price, decimal_promo_price, promo_subtotal, …}`;
- Пустая корзина: `delivery_fee: 0` всегда — тариф по пустой корзине НЕ читать,
  брать `deliveryThresholds` из brand/place.

## Промо в выдаче и меню

- Поиск (`full-text-search/v1/search`): `chips[].payload.text.value` —
  «-400₽ на первый заказ», «Бесплатная доставка» (тексты, без чисел);
  `items[]`: `price`, `decimal_price`, `decimal_old_price`, `price_discount_value`.
- Меню (`menu/retrieve`): `promoTypes[]`, `badges[] {text.value, background, type}`;
  promo-цены блюда в меню нет — только `promo_price` в корзине/выдаче.

## Плюс и гость

- `GET /eats/v1/eats-plus/v1/status?latitude&longitude`: auth → `200 {}`
  (пусто у аккаунта без Plus), гость → `401`.
- Персонализация тарифа доказана: один place/координаты — 89 ₽ auth vs 119 ₽
  гость; порог бесплатности одинаков. Query `plus_subscription_toggle_state`
  у cart-эндпоинтов = переключатель.
- Купоны: жив только `POST /eats/v1/coupons/referral` (204). Маршрут
  применения промокода — в ленивом чанке чекаута, не перехвачен; UI-строки
  `couponCheckout`, `coupon_checkout` в бандлах. Применение купона меняет
  состояние и не является частью выбора предложения.
