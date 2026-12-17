import assert from "node:assert/strict";
import { test } from "node:test";

import { SessionValidationPipeline } from "../adapters/outbound/pipelines";

import type { IYandexFoodSessionValidationAdapter } from "../common/interfaces";

import { SessionValidationStatus } from "../common/enums";

import { createPipelineBrowserHarness, unexpected } from "./pipeline.fixtures.js";

function validationAdapter(
  execute: IYandexFoodSessionValidationAdapter["execute"],
): IYandexFoodSessionValidationAdapter {
  return { execute };
}

test("SessionValidationPipeline устанавливает куки, проверяет сессию и закрывает браузер", async () => {
  const harness = createPipelineBrowserHarness();
  const status = SessionValidationStatus.Active;

  const pipeline = new SessionValidationPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    validationAdapter(async (page) => {
      harness.calls.push("validate");
      assert.equal(page, harness.authorizedPage);
      return status;
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies);

  assert.equal(result, status);
  assert.deepEqual(harness.calls, ["browser", "cookies", "validate", "close"]);
  assert.deepEqual(harness.cookieCalls, [
    {
      browser: harness.browser,
      page: harness.page,
      cookies: harness.cookies,
    },
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SessionValidationPipeline закрывает браузер и пробрасывает ошибку установки кук", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("cookies failed");

  const pipeline = new SessionValidationPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter({
      execute: async () => {
        harness.calls.push("cookies");
        throw error;
      },
    }),
    validationAdapter(async () => unexpected("validate")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SessionValidationPipeline закрывает браузер и пробрасывает ошибку проверки", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("validation failed");

  const pipeline = new SessionValidationPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    validationAdapter(async () => {
      harness.calls.push("validate");
      throw error;
    }),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "validate", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SessionValidationPipeline не закрывает браузер, если он не был создан", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("browser failed");

  const pipeline = new SessionValidationPipeline(
    harness.browserAdapter({
      execute: async () => {
        harness.calls.push("browser");
        throw error;
      },
    }),
    harness.cookiesAdapter(),
    validationAdapter(async () => unexpected("validate")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser"]);
  assert.deepEqual(harness.closedBrowsers, []);
});
