import assert from "node:assert/strict";
import { test } from "node:test";

import { YandexFoodAddressNormalizationAdapter } from "../adapters/outbound/yandex_food/address-normalization";
import { YandexFoodAddressesAdapter } from "../adapters/outbound/yandex_food/addresses";

import { createFakePage } from "./yandex-food.fixtures.js";

test("YandexFoodAddressesAdapter отправляет таймаут и фильтрует невалидные адреса", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: [
      {
        type: { id: 1 },
        full_text: "Дом",
        location: { latitude: 55.7, longitude: 37.6 },
      },
      {
        type: { id: 2 },
        full_text: "Работа",
        location: { latitude: 55.8, longitude: 37.7 },
      },
      { type: { id: 3 }, full_text: "Без координат", location: {} },
      {
        type: { id: "bad" },
        full_text: "Плохой тип",
        location: { latitude: 1, longitude: 2 },
      },
    ],
  }));
  const adapter = new YandexFoodAddressesAdapter();

  const addresses = await adapter.execute(fake.page);

  const options = fake.calls[0].options as { timeout: number };
  assert.equal(options.timeout, 60_000);
  assert.deepEqual(addresses, [
    {
      typeId: 1,
      fullText: "Дом",
      coordinates: { latitude: 55.7, longitude: 37.6 },
    },
    {
      typeId: 2,
      fullText: "Работа",
      coordinates: { latitude: 55.8, longitude: 37.7 },
    },
  ]);
});

test("YandexFoodAddressesAdapter различает ошибки авторизации, HTTP и формата", async () => {
  const adapter = new YandexFoodAddressesAdapter();

  for (const status of [401, 403]) {
    const fake = createFakePage(() => ({ status }));
    await assert.rejects(
      () => adapter.execute(fake.page),
      { message: "Сессия Яндекс Еды не авторизована" },
    );
  }

  const serverError = createFakePage(() => ({ status: 500 }));
  await assert.rejects(
    () => adapter.execute(serverError.page),
    { message: "Не удалось получить адреса пользователя: HTTP 500" },
  );

  const badPayload = createFakePage(() => ({
    status: 200,
    body: { addresses: [] },
  }));
  await assert.rejects(
    () => adapter.execute(badPayload.page),
    { message: "Неожиданный ответ сервиса адресов Яндекс Еды" },
  );
});

test("YandexFoodAddressNormalizationAdapter отправляет таймаут и выбирает кандидата адреса", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: {
      results: [
        { type: "other", text: "Другое", position: [1, 2] },
        { type: "address", text: " Москва ", position: [37.6, 55.7] },
      ],
    },
  }));
  const adapter = new YandexFoodAddressNormalizationAdapter();

  const result = await adapter.execute(fake.page, "Тверская 1");

  const options = fake.calls[0].options as {
    timeout: number;
    data: {
      action: string;
      type: string;
      part: string;
      state: { current_mode: string };
    };
  };
  assert.equal(options.timeout, 60_000);
  assert.deepEqual(options.data, {
    action: "user_input",
    type: "a",
    part: "Тверская 1",
    state: { current_mode: "eats" },
  });
  assert.deepEqual(result, {
    fullText: "Москва",
    coordinates: { longitude: 37.6, latitude: 55.7 },
  });
});

test("YandexFoodAddressNormalizationAdapter отклоняет HTTP-ошибку и отсутствие кандидата", async () => {
  const adapter = new YandexFoodAddressNormalizationAdapter();

  const httpError = createFakePage(() => ({ status: 500 }));
  await assert.rejects(
    () => adapter.execute(httpError.page, "адрес"),
    { message: "Геокодер Яндекс Еды вернул HTTP 500" },
  );

  const noCandidate = createFakePage(() => ({
    status: 200,
    body: { results: [{ type: "other", text: "x", position: [1, 2] }] },
  }));
  await assert.rejects(
    () => adapter.execute(noCandidate.page, "адрес"),
    { message: "Не удалось определить адрес: адрес" },
  );
});
