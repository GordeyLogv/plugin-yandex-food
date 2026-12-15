# Геокодирование адреса (текст → координаты)

Все три маршрута — BFF Еды, прокси Яндекс Карт (`suggest.geosuggest`). **Авторизация не требуется**: переиграно fetch'ем без куки и curl без браузера → 200. Достаточно заголовка `content-type: application/json`. Порядок координат везде `[longitude, latitude]`.

## POST /eats/v1/persuggest/v1/suggest — подсказки адресов

Провокация: ввод в поле «Введите улицу и дом» пикера адреса (по одному запросу на изменение строки).

Тело (обязательны `action`, `type`, `part`, непустой `state`; без `action`/`state` → 400):

```json
{ "action": "user_input", "type": "a", "part": "Москва, Тверская 1",
  "state": { "current_mode": "eats", "bbox": [37.057361, 55.350331, 38.429321, 56.070876] } }
```

`state.current_mode` достаточно; `bbox` ([w,s,e,n]) увеличивает число результатов. `part` — любые варианты: «Тверская 1», «Москва, Тверская 1».

Скелет ответа 200:

```
{ results: [{ id: string, lang: "rus", log: string /*JSON: where{name,source_id}, suggest_reqid*/,
    method: "geosuggest", position: [lon, lat],       // ← координаты здесь
    text: "Москва, Тверская улица, 1 ", title: {text, hl}, subtitle: {text},
    uri: "ymapsbm1://geo?data=...", type: "address"|"organization"|...,
    distance: {text, value}, action: "search", tags: ["house"] }] }
```

Пример: «Арбат 10» → `position: [37.596596, 55.751431]` (curl, без куки).

## POST /eats/v1/persuggest/v1/finalsuggest — финализация выбора

Провокация: клик по подсказке. Тело: `{ "action": "finalize", "type": "a", "prev_log": "<results[i].log из suggest>", "position": [lon,lat], "state": {"current_mode":"eats"} }`.

Ответ 200: `{ results: [{ method: "fs_finalize_toponym_eats", position: [lon,lat] /*уточнённые*/, text, short_text, title, uri, type: "address", country, country_code: "RU", city, street, house }], zones, points, services, typed_experiments }`. Пример: «Тверская 1» → `[37.6147157174475, 55.75631527958286]`, `city/street/house` распарсены.

## POST /eats/v1/persuggest/v1/zerosuggest — сохранённые адреса при пустом вводе

Тело: `{ "type": "a", "position": [0, 0], "state": {"current_mode":"eats","bbox":[...]} }`. Ответ: `results[]` с `method: "userplace"`, `userplace_id`, `position`, `userplace_info: {name, place_type: "home"}`, теги `["userplace","userplace_home"]`, `entrance/floor_number/doorphone_number/quarters_number`.

## Типы сохранённых адресов (GET /api/v3/user/addresses)

`type: { id, name }`; enum из бандла `eats.desktop.44706`: `{ Another: 0, Home: 1, Work: 2 }`. Домашний адрес = `type.id === 1` (name «Дом»). «Работа» — id 2, «Другое» — id 0 (серверные строки names для 0/2 не верифицированы). `reliable` — флаг точности координат, не признак «дома».

## Мёртвые пути

`GET /eats/v1/geocode`, `GET /api/v3/geocode`, `POST /eats/v1/geosuggest/v1/suggest` — 404.
