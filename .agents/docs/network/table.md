# Каталог сетевых маршрутов

Таблица известных API-маршрутов. Детальная информация — в файле маршрута,
общая для всех (базовый URL, авторизация) — в `_common.md`.

Статусы: ✅ работает / ⚠️ изменился / ❌ не отвечает.
«Проверен» — дата последнего переигрывания через `net-scout`.

| Маршрут                                         | Метод  | Назначение                                                 | Статус | Проверен   | Файл                   |
| ----------------------------------------------- | ------ | ---------------------------------------------------------- | ------ | ---------- | ---------------------- |
| `/eats/v1/cart/v2/multi-carts`                  | POST   | Список всех корзин (id, позиции, суммы, place_slug)        | ✅     | 2026-12-14 | [cart.md](cart.md)     |
| `/eats/v1/cart/v2/full-carts`                   | POST   | Полная корзина заведения (items, total, promos, place)     | ✅     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v1/cart`                                  | POST   | Добавить блюдо в корзину                                   | ✅     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v1/cart/{position_id}`                    | PUT    | Изменить количество или опции позиции                      | ✅     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v1/cart/{position_id}`                    | DELETE | Удалить позицию из корзины                                 | ✅     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v2/cart`                                  | DELETE | Очистить корзину заведения                                 | ✅     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v2/cart`                                  | GET    | Чтение корзины — легаси-гипотеза, мёртв (405)              | ❌     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v1/cart`                                  | GET    | Легаси-чтение: 200, но всегда пусто при наполненной v2     | ⚠️     | 2026-12-14 | [cart.md](cart.md)     |
| `/api/v3/user/addresses`                        | GET    | Проверка активности сессии (200 auth / 401 guest)          | ✅     | 2026-12-15 | [auth.md](auth.md)     |
| `/web-api/passport/profile`                     | GET    | Профиль пользователя (200 и гостю — для сессии не годится) | ⚠️     | 2026-12-14 | [auth.md](auth.md)     |
| `https://suggest-multi.yandex.net/eats-suggest` | GET    | Подсказки поиска                                           | ✅     | 2026-12-14 | [search.md](search.md) |
| `/eats/v1/full-text-search/v1/search`           | POST   | Выдача поиска (заведения и блюда)                          | ✅     | 2026-12-14 | [search.md](search.md) |
| `/eats/v1/eats-catalog/v2/brand/place`          | GET    | Карточка заведения, маппинг brand_slug → placeSlug         | ✅     | 2026-12-14 | [search.md](search.md) |
| `/api/v2/menu/retrieve/{placeSlug}`             | GET    | Меню заведения; у магазинов пусто                        | ⚠️     | 2026-12-16 | [search.md](search.md) |
| `/api/v2/menu/goods`                            | POST   | Меню магазина                                             | ✅     | 2026-12-16 | [search.md](search.md) |
| `/eats/v1/persuggest/v1/suggest`                | POST   | Текст адреса → координаты (`results[i].position=[lon,lat]`), без auth  | ✅     | 2026-12-15 | [geocoding.md](geocoding.md) |
| `/eats/v1/persuggest/v1/finalsuggest`           | POST   | Финализация подсказки: уточнённые координаты + city/street/house      | ✅     | 2026-12-15 | [geocoding.md](geocoding.md) |
| `/eats/v1/persuggest/v1/zerosuggest`            | POST   | Пустой ввод: сохранённые адреса с `place_type`/тегом `userplace_home` | ✅     | 2026-12-15 | [geocoding.md](geocoding.md) |
| `/eats/v1/eats-plus/v1/status`                  | GET    | Статус Плюс: 200 auth / 401 guest; доставку не описывает   | ✅     | 2026-12-15 | [delivery.md](delivery.md) |
| `/eats/v1/coupons/referral`                     | POST   | Реферальный купон (204, тело пустое)                       | ✅     | 2026-12-15 | [delivery.md](delivery.md) |
