import assert from "node:assert/strict";
import { test } from "node:test";

import { CartPipeline } from "../adapters/outbound/pipelines";

import type {
  IYandexFoodCartAdapter,
  IYandexFoodCartInput,
  IYandexFoodCartResult,
} from "../common/interfaces";

import { createPipelineBrowserHarness, unexpected } from "./pipeline.fixtures.js";

function cartInput(): IYandexFoodCartInput {
  return {
    placeSlug: "place",
    placeBusiness: "restaurant",
    itemId: 10,
    quantity: 1,
    coordinates: { latitude: 55.75, longitude: 37.62 },
  };
}

function cartResult(): IYandexFoodCartResult {
  return {
    cartId: "cart-1",
    positionId: 1,
    itemId: 10,
    quantity: 1,
    total: 500,
  };
}

function cartAdapter(
  execute: IYandexFoodCartAdapter["execute"],
): IYandexFoodCartAdapter {
  return { execute };
}

test("CartPipeline передаёт вход в адаптер корзины и закрывает браузер", async () => {
  const harness = createPipelineBrowserHarness();
  const input = cartInput();
  const result = cartResult();

  const pipeline = new CartPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    cartAdapter(async (page, receivedInput) => {
      harness.calls.push("cart");
      assert.equal(page, harness.authorizedPage);
      assert.equal(receivedInput, input);
      return result;
    }),
    harness.closeAdapter(),
  );

  const received = await pipeline.execute(harness.cookies, input);

  assert.equal(received, result);
  assert.deepEqual(harness.calls, ["browser", "cookies", "cart", "close"]);
  assert.deepEqual(harness.cookieCalls, [
    {
      browser: harness.browser,
      page: harness.page,
      cookies: harness.cookies,
    },
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("CartPipeline не закрывает браузер, если он не был создан", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("browser failed");

  const pipeline = new CartPipeline(
    harness.browserAdapter({
      execute: async () => {
        harness.calls.push("browser");
        throw error;
      },
    }),
    harness.cookiesAdapter(),
    cartAdapter(async () => unexpected("cart")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, cartInput()),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser"]);
  assert.deepEqual(harness.closedBrowsers, []);
});

test("CartPipeline закрывает браузер и пробрасывает ошибку установки кук", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("cookies failed");

  const pipeline = new CartPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter({
      execute: async () => {
        harness.calls.push("cookies");
        throw error;
      },
    }),
    cartAdapter(async () => unexpected("cart")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, cartInput()),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("CartPipeline закрывает браузер и пробрасывает ошибку адаптера корзины", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("cart failed");

  const pipeline = new CartPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    cartAdapter(async () => {
      harness.calls.push("cart");
      throw error;
    }),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, cartInput()),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "cart", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});
