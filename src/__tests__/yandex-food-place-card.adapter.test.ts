import assert from "node:assert/strict";
import { test } from "node:test";

import { YandexFoodPlaceCardAdapter } from "../adapters/outbound/yandex_food/place-card";

import {
  createFakePage,
  createRetryToolStub,
} from "./yandex-food.fixtures.js";

function placeCardBody(): unknown {
  return {
    payload: {
      foundPlace: {
        place: {
          rating: 4.8,
          ratingCount: 120,
          minimalOrderPrice: 500,
          deliveryConditions: "Условия",
          deliveryThresholds: [
            {
              orderPrice: { min: 0, max: 1000 },
              deliveryCost: 149,
            },
            {
              orderPrice: { min: 1000, max: null },
              deliveryCost: 0,
            },
            {
              orderPrice: { min: 2000 },
            },
          ],
          small_order_fee: [{ amount: "50", threshold: "300" }],
          service_fee: { amount: "20" },
          promos: [{ name: "Промо" }, {}, { name: "Ещё" }],
        },
        locationParams: { deliveryTime: { min: 30, max: 50 } },
      },
    },
  };
}

test("YandexFoodPlaceCardAdapter передаёт параметры и таймаут и маппит карточку", async () => {
  const fake = createFakePage(() => ({ status: 200, body: placeCardBody() }));
  const adapter = new YandexFoodPlaceCardAdapter(createRetryToolStub());

  const card = await adapter.execute(fake.page, "brand-1", {
    latitude: 55.7,
    longitude: 37.6,
  });

  const options = fake.calls[0].options as {
    timeout: number;
    params: {
      brand_slug: string;
      latitude: number;
      longitude: number;
    };
  };
  assert.equal(options.timeout, 60_000);
  assert.deepEqual(options.params, {
    brand_slug: "brand-1",
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.deepEqual(card, {
    delivery: {
      minimalOrderCost: 500,
      freeDeliveryFrom: 1000,
      steps: [
        { minOrderCost: 0, maxOrderCost: 1000, deliveryCost: 149 },
        { minOrderCost: 1000, maxOrderCost: null, deliveryCost: 0 },
      ],
      smallOrderFee: { amount: 50, threshold: 300 },
      serviceFee: "20",
      deliveryMinutes: { min: 30, max: 50 },
      conditionsText: "Условия",
      promos: ["Промо", "Ещё"],
    },
    rating: 4.8,
    ratingCount: 120,
  });
});

test("YandexFoodPlaceCardAdapter возвращает null без foundPlace", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: { payload: {} },
  }));
  const adapter = new YandexFoodPlaceCardAdapter(createRetryToolStub());

  assert.equal(
    await adapter.execute(fake.page, "brand-1", {
      latitude: 55.7,
      longitude: 37.6,
    }),
    null,
  );
});

test("YandexFoodPlaceCardAdapter ретраит 429/5xx/сетевые ошибки, но не 4xx", async () => {
  const adapter = new YandexFoodPlaceCardAdapter(createRetryToolStub());
  let calls = 0;
  const retryableFake = createFakePage(() => {
    calls += 1;
    return calls === 1
      ? { status: 500 }
      : { status: 200, body: placeCardBody() };
  });
  const card = await adapter.execute(retryableFake.page, "brand-1", {
    latitude: 55.7,
    longitude: 37.6,
  });
  assert.equal(retryableFake.calls.length, 2);
  assert.equal(card?.rating, 4.8);

  const badRequestFake = createFakePage(() => ({ status: 400 }));
  await assert.rejects(
    () =>
      adapter.execute(badRequestFake.page, "brand-1", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    /Карточка заведения Яндекс Еды вернула HTTP 400/,
  );
  assert.equal(badRequestFake.calls.length, 1);

  const networkError = new Error("network failed");
  const networkFake = createFakePage(() => {
    throw networkError;
  });
  await assert.rejects(
    () =>
      adapter.execute(networkFake.page, "brand-1", {
        latitude: 55.7,
        longitude: 37.6,
      }),
    (error: unknown) => error === networkError,
  );
  assert.equal(networkFake.calls.length, 3);
});
