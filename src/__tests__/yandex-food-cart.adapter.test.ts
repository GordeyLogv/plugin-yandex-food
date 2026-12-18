import assert from "node:assert/strict";
import { test } from "node:test";

import { YandexFoodCartAdapter } from "../adapters/outbound/yandex_food/cart";

import type { IYandexFoodCartInput } from "../common/interfaces";

import {
  createFakePage,
  createRetryToolStub,
} from "./yandex-food.fixtures.js";

function cartInput(): IYandexFoodCartInput {
  return {
    placeSlug: "place-1",
    placeBusiness: "restaurant",
    itemId: 42,
    quantity: 1,
    coordinates: { latitude: 55.7, longitude: 37.6 },
  };
}

function cartBody(): unknown {
  return {
    item_id: 42,
    id: 7,
    cart: { id: "cart-1", total: 500 },
  };
}

test("YandexFoodCartAdapter отправляет корзину с таймаутом и маппит ответ", async () => {
  const fake = createFakePage(() => ({ status: 200, body: cartBody() }));
  const adapter = new YandexFoodCartAdapter(createRetryToolStub());
  const input = cartInput();

  const result = await adapter.execute(fake.page, input);

  const options = fake.calls[0].options as {
    timeout: number;
    params: { longitude: number; latitude: number; screen: string };
    data: {
      quantity: number;
      place_slug: string;
      place_business: string;
      item_options: unknown[];
      item_id: number;
    };
  };
  assert.equal(options.timeout, 60_000);
  assert.equal(options.params.longitude, 37.6);
  assert.equal(options.params.latitude, 55.7);
  assert.equal(options.params.screen, "menu");
  assert.deepEqual(options.data, {
    quantity: 1,
    place_slug: "place-1",
    place_business: "restaurant",
    item_options: [],
    item_id: 42,
  });
  assert.deepEqual(result, {
    cartId: "cart-1",
    positionId: 7,
    itemId: 42,
    quantity: 1,
    total: 500,
  });
});

test("YandexFoodCartAdapter отклоняет неполный ответ", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: { item_id: 42, id: 7, cart: { id: "cart-1" } },
  }));
  const adapter = new YandexFoodCartAdapter(createRetryToolStub());

  await assert.rejects(
    () => adapter.execute(fake.page, cartInput()),
    { message: "Ответ корзины Яндекс Еды не содержит обязательных полей" },
  );
});

test("YandexFoodCartAdapter ретраит только 429", async () => {
  const adapter = new YandexFoodCartAdapter(createRetryToolStub());
  let calls = 0;
  const retryableFake = createFakePage(() => {
    calls += 1;
    return calls === 1
      ? { status: 429 }
      : { status: 200, body: cartBody() };
  });
  const result = await adapter.execute(retryableFake.page, cartInput());
  assert.equal(retryableFake.calls.length, 2);
  assert.equal(result.cartId, "cart-1");

  const serverErrorFake = createFakePage(() => ({ status: 500 }));
  await assert.rejects(
    () => adapter.execute(serverErrorFake.page, cartInput()),
    /Корзина Яндекс Еды вернула HTTP 500/,
  );
  assert.equal(serverErrorFake.calls.length, 1);

  const networkError = new Error("network failed");
  const networkFake = createFakePage(() => {
    throw networkError;
  });
  await assert.rejects(
    () => adapter.execute(networkFake.page, cartInput()),
    (error: unknown) => error === networkError,
  );
  assert.equal(networkFake.calls.length, 1);
});
