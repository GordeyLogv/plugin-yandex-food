# Общее для всех маршрутов

- **Базовый URL API**: `https://eda.yandex.ru` — префиксы `/api/v1`, `/api/v2`,
  `/api/v3`, `/web-api`, `/eats/v1` (BFF). Подсказки поиска — отдельный хост
  `https://suggest-multi.yandex.net`.
- **Авторизация**: кука `Session_id` (HttpOnly, домен `.yandex.ru`), в запросах —
  `credentials: include`. `yandexuid`, `sessionid2`, `PHPSESSID`, `eda_web` её не
  заменяют. Секретных заголовков нет: `Authorization` и `x-csrf-token` не
  используются. Гостевая корзина работает без авторизации (привязка к
  `x-device-id` / `x-client-session`), поэтому `200` с пустым телом не означает
  «не авторизован».
- **Заголовки, общие для запросов**: обязательных нет — запрос без них возвращает
  тот же ответ. Браузер дополнительно шлёт `x-requested-with: XMLHttpRequest`,
  `x-platform: desktop_web`, `x-ya-coordinates`, `x-app-version`, `x-device-id`,
  `x-client-session`; на серверную валидацию они не влияют (проверено
  переигрыванием). Для POST — `content-type: application/json`.
- **Геолокация**: query-параметры `longitude` и `latitude` — координаты адреса
  доставки; дублируются заголовком `x-ya-coordinates: latitude=...,longitude=...`.
  Адреса аккаунта отдаёт `GET /api/v3/user/addresses` (см. `auth.md`).
- **Исключение по заголовкам**: для КБЖУ в `/api/v2/menu/retrieve` нужен
  заголовок `x-device-id` (любое непустое значение). Кука `eda_web` — JS-состояние
  фронта (URL-encoded JSON, deviceId в `.app.xDeviceId`), сервер её не ставит и
  не требует.
- **Сайт и зоны исследования**: Яндекс Еда (`eda.yandex.ru`). Исследованные зоны:
  корзина (`cart.md`), сессия и авторизация (`auth.md`), поиск и каталог
  (`search.md`), геокодирование адресов (`geocoding.md`).
