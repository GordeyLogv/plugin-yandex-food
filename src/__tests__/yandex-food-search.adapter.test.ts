import assert from "node:assert/strict";
import { test } from "node:test";

import { YandexFoodSearchAdapter } from "../adapters/outbound/yandex_food/search";

import {
  createFakePage,
  createRetryToolStub,
} from "./yandex-food.fixtures.js";

function placesPayload(
  slug: string,
  itemsCount = 1,
  nextContext?: string,
): unknown {
  return {
    blocks: [
      {
        type: "places",
        payload: {
          "0": {
            slug,
            title: "Кафе",
            available: true,
            items: Array.from({ length: itemsCount }, (_, index) => ({
              id: index + 1,
              title: `Блюдо ${index + 1}`,
              price: "100 ₽",
              decimal_price: 100,
              weight: "100 г",
            })),
          },
        },
      },
    ],
    ...(nextContext === undefined
      ? {}
      : { pagination: { context: nextContext } }),
  };
}

test("YandexFoodSearchAdapter отправляет параметры, таймаут и маппит места", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: placesPayload("place-1"),
  }));
  const adapter = new YandexFoodSearchAdapter(createRetryToolStub());

  const places = await adapter.execute(fake.page, "пицца", {
    latitude: 55.7,
    longitude: 37.6,
  });

  const options = fake.calls[0].options as {
    timeout: number;
    failOnStatusCode: boolean;
    data: { text: string; location: { latitude: number; longitude: number } };
  };
  assert.equal(fake.calls.length, 1);
  assert.equal(fake.calls[0].method, "post");
  assert.match(fake.calls[0].url, /full-text-search\/v1\/search/);
  assert.equal(options.timeout, 60_000);
  assert.equal(options.failOnStatusCode, false);
  assert.equal(options.data.text, "пицца");
  assert.deepEqual(options.data.location, {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(places.length, 1);
  assert.equal(places[0].slug, "place-1");
  assert.equal(places[0].title, "Кафе");
  assert.equal(places[0].available, true);
  assert.equal(places[0].items[0].title, "Блюдо 1");
  assert.equal(places[0].items[0].priceValue, 100);
  assert.equal(places[0].items[0].weightGrams, 100);
});

test("YandexFoodSearchAdapter пропускает элементы без slug", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: {
      blocks: [
        {
          type: "places",
          payload: {
            "0": { title: "Без slug" },
            "1": { slug: "ok", title: "Кафе" },
          },
        },
      ],
    },
  }));
  const adapter = new YandexFoodSearchAdapter(createRetryToolStub());

  const places = await adapter.execute(fake.page, "суп", {
    latitude: 55.7,
    longitude: 37.6,
  });

  assert.equal(places.length, 1);
  assert.equal(places[0].slug, "ok");
});

test("YandexFoodSearchAdapter останавливается на пустом или повторном курсоре", async () => {
  let request = 0;
  const repeatedFake = createFakePage(() => {
    request += 1;
    return {
      status: 200,
      body: placesPayload(`place-${request}`, 1, "same-cursor"),
    };
  });
  const adapter = new YandexFoodSearchAdapter(createRetryToolStub());
  const repeatedPlaces = await adapter.execute(repeatedFake.page, "суп", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(repeatedFake.calls.length, 2);
  assert.equal(repeatedPlaces.length, 2);

  const emptyFake = createFakePage(() => ({
    status: 200,
    body: placesPayload("place-1", 1, ""),
  }));
  const emptyPlaces = await adapter.execute(emptyFake.page, "суп", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(emptyFake.calls.length, 1);
  assert.equal(emptyPlaces.length, 1);
});

test("YandexFoodSearchAdapter соблюдает лимиты 15 страниц и 4000 блюд", async () => {
  let request = 0;
  const pagesFake = createFakePage(() => {
    request += 1;
    return {
      status: 200,
      body: placesPayload(`place-${request}`, 1, `cursor-${request}`),
    };
  });
  const adapter = new YandexFoodSearchAdapter(createRetryToolStub());
  const pagesPlaces = await adapter.execute(pagesFake.page, "суп", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(pagesFake.calls.length, 15);
  assert.equal(pagesPlaces.length, 15);

  const offersFake = createFakePage(() => ({
    status: 200,
    body: placesPayload("place-1", 4_000, "next"),
  }));
  const offersPlaces = await adapter.execute(offersFake.page, "суп", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(offersFake.calls.length, 1);
  assert.equal(offersPlaces[0].items.length, 4_000);
});

test("YandexFoodSearchAdapter ретраит 429/5xx/сетевые ошибки, но не 4xx", async () => {
  const adapter = new YandexFoodSearchAdapter(createRetryToolStub());
  let calls = 0;
  const retryableFake = createFakePage(() => {
    calls += 1;
    return calls === 1
      ? { status: 500 }
      : { status: 200, body: placesPayload("place-1") };
  });
  const places = await adapter.execute(retryableFake.page, "суп", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(retryableFake.calls.length, 2);
  assert.equal(places.length, 1);

  const badRequestFake = createFakePage(() => ({ status: 400 }));
  await assert.rejects(
    () =>
      adapter.execute(badRequestFake.page, "суп", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    /Поиск Яндекс Еды вернул HTTP 400/,
  );
  assert.equal(badRequestFake.calls.length, 1);

  const networkError = new Error("network failed");
  const networkFake = createFakePage(() => {
    throw networkError;
  });
  await assert.rejects(
    () =>
      adapter.execute(networkFake.page, "суп", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    (error: unknown) => error === networkError,
  );
  assert.equal(networkFake.calls.length, 3);

  const jsonError = new Error("invalid json");
  const jsonFake = createFakePage(() => ({
    status: 200,
    jsonError,
  }));
  await assert.rejects(
    () =>
      adapter.execute(jsonFake.page, "суп", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    (error: unknown) => error === jsonError,
  );
  assert.equal(jsonFake.calls.length, 3);
});
