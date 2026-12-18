import assert from "node:assert/strict";
import { test } from "node:test";

import { YandexFoodMenuAdapter } from "../adapters/outbound/yandex_food/menu";

import {
  createFakePage,
  createRetryToolStub,
} from "./yandex-food.fixtures.js";

function menuBody(): unknown {
  return {
    payload: {
      categories: [
        {
          name: "Пицца",
          items: [
            {
              id: 101,
              publicId: "pub-1",
              weight: "250 г",
              nutrients_detailed: {
                calories: { value: "250" },
                proteins: { value: "10,5" },
                fats: { value: "8" },
                carbohydrates: { value: "30" },
                description: { value: "меню" },
              },
            },
            {
              id: "not-number",
              publicId: 123,
            },
          ],
        },
      ],
    },
  };
}

test("YandexFoodMenuAdapter передаёт параметры и таймаут и маппит позиции меню", async () => {
  const fake = createFakePage(() => ({ status: 200, body: menuBody() }));
  const adapter = new YandexFoodMenuAdapter(createRetryToolStub());

  const items = await adapter.execute(fake.page, "place 1", {
    latitude: 55.7,
    longitude: 37.6,
  });

  const options = fake.calls[0].options as {
    timeout: number;
    params: { latitude: number; longitude: number; autoTranslate: string };
    headers: { "x-device-id": string };
  };
  assert.match(fake.calls[0].url, /\/place%201$/);
  assert.equal(options.timeout, 60_000);
  assert.deepEqual(options.params, {
    latitude: 55.7,
    longitude: 37.6,
    autoTranslate: "false",
  });
  assert.ok(options.headers["x-device-id"].length > 0);
  assert.deepEqual(items, [
    {
      publicId: "pub-1",
      weightGrams: 250,
      nutrients: {
        calories: 250,
        proteins: 10.5,
        fats: 8,
        carbohydrates: 30,
      },
      isEstimated: true,
      sourceDescription: "меню",
      categoryNames: ["Пицца"],
      menuItemId: 101,
    },
    {
      publicId: null,
      weightGrams: null,
      nutrients: null,
      isEstimated: false,
      sourceDescription: null,
      categoryNames: ["Пицца"],
      menuItemId: null,
    },
  ]);
});

test("YandexFoodMenuAdapter возвращает пустой список при пустом меню", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: { payload: { categories: [] } },
  }));
  const adapter = new YandexFoodMenuAdapter(createRetryToolStub());

  assert.deepEqual(
    await adapter.execute(fake.page, "place", {
      latitude: 55.7,
      longitude: 37.6,
    }),
    [],
  );
});

test("YandexFoodMenuAdapter ретраит 429/5xx/сетевые ошибки, но не 4xx", async () => {
  const adapter = new YandexFoodMenuAdapter(createRetryToolStub());
  let calls = 0;
  const retryableFake = createFakePage(() => {
    calls += 1;
    return calls === 1
      ? { status: 429 }
      : { status: 200, body: menuBody() };
  });
  const items = await adapter.execute(retryableFake.page, "place", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(retryableFake.calls.length, 2);
  assert.equal(items.length, 2);

  const badRequestFake = createFakePage(() => ({ status: 400 }));
  await assert.rejects(
    () =>
      adapter.execute(badRequestFake.page, "place", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    /Меню Яндекс Еды вернуло HTTP 400/,
  );
  assert.equal(badRequestFake.calls.length, 1);

  const networkError = new Error("network failed");
  const networkFake = createFakePage(() => {
    throw networkError;
  });
  await assert.rejects(
    () =>
      adapter.execute(networkFake.page, "place", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    (error: unknown) => error === networkError,
  );
  assert.equal(networkFake.calls.length, 3);
});
