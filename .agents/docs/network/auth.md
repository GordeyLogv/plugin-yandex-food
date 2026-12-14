# Проверка сессии / авторизации

- **Маршрут-победитель**: `GET https://eda.yandex.ru/api/v3/user/addresses`
- **Разделение по коду ответа**:
  - авторизован → `200`, тело — массив адресов;
  - гость (без куки) → `401` `{"code":"USER_UNAUTHORIZED","message":"User is not authorized to make this request"}`;
  - мусорная/протухшая `Session_id` → `401` `{"code":"unauthorized","message":"Not authorized request"}`.
- **Авторизация**: единственная кука `Session_id` (HttpOnly, домен `.yandex.ru`).
  `yandexuid`, `sessionid2`, `PHPSESSID`, `eda_web` — не нужны и не заменяют.
- **Заголовки**: обязательных нет; `accept`/`x-requested-with`/`x-platform`/`referer`
  убирались по одному и все разом — ответ остаётся `200`.
- **localStorage/токены**: не нужны (подтверждено: чистый контекст + одна кука → `200`).
- **Программный доступ**: работает `page.request.get`/`request.get` с `addCookies`
  или явным `Cookie`-заголовком, без навигации на сайт.
- **Скелет ответа 200**:
  `[{ id: string, user_id: string, type: {id: number, name: string}, country, city,
     street, house, entrance?, floor?, office?, doorcode?,
     location: {latitude: number, longitude: number}, comment: string,
     reliable: boolean, full_text, short_text, uri: string, version: number,
     updated_at: ISO-string, title: string }]`

## Отвергнутые кандидаты

- `GET /web-api/passport/profile` — `200 {}` и гостю, и с мусорной кукой; авторизован —
  `200 {uid, login, name, avatar, isBetaTester, isYandexEmployee}`. Годится только как
  дополнительная сигнатура (непустое тело), по коду не различает.
- `POST /eats/v1/cart/v2/multi-carts`, `POST /eats/v1/cart/v2/full-carts` — `200` и гостю.
- `GET /api/v2/cart` — `405` (мёртв).
- Мёртвые пути: `/web-api/user/addresses`, `/web-api/session` (Not found),
  `/eats/v1/order/v2/orders` (path_not_found), `/api/v2/order`, `/api/v3/user` (notFound).
