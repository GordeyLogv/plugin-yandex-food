import assert from "node:assert/strict";
import { test } from "node:test";

import { AuthPipeline } from "../adapters/outbound/pipelines";

import type {
  IYandexFoodAuthAdapter,
  IYandexFoodAuthState,
} from "../common/interfaces";

import { createPipelineBrowserHarness } from "./pipeline.fixtures.js";

function authState(): IYandexFoodAuthState {
  return {
    cookies: [],
    origins: [],
  };
}

function authAdapter(
  execute: IYandexFoodAuthAdapter["execute"],
): IYandexFoodAuthAdapter {
  return { execute };
}

test("AuthPipeline возвращает состояние входа и закрывает браузер", async () => {
  const harness = createPipelineBrowserHarness();
  const state = authState();

  const pipeline = new AuthPipeline(
    harness.browserAdapter(),
    authAdapter(async (page) => {
      harness.calls.push("auth");
      assert.equal(page, harness.page);
      return state;
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute();

  assert.equal(result, state);
  assert.deepEqual(harness.calls, ["browser", "auth", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("AuthPipeline закрывает браузер и пробрасывает ошибку входа", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("auth failed");

  const pipeline = new AuthPipeline(
    harness.browserAdapter(),
    authAdapter(async () => {
      harness.calls.push("auth");
      throw error;
    }),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "auth", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("AuthPipeline не закрывает браузер, если он не был создан", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("browser failed");

  const pipeline = new AuthPipeline(
    harness.browserAdapter({
      execute: async () => {
        harness.calls.push("browser");
        throw error;
      },
    }),
    authAdapter(async () => {
      harness.calls.push("auth");
      return authState();
    }),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser"]);
  assert.deepEqual(harness.closedBrowsers, []);
});
