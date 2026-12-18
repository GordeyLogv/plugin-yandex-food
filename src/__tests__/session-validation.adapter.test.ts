import assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright";

import { YandexFoodSessionValidationAdapter } from "../adapters/outbound/yandex_food/validation";
import { SessionValidationStatus } from "../common/enums";

function pageWithStatus(status: number): Page {
  return {
    request: {
      get: async () => ({
        status: () => status,
      }),
    },
  } as unknown as Page;
}

test("YandexFoodSessionValidationAdapter различает активную и истёкшую сессию", async () => {
  const adapter = new YandexFoodSessionValidationAdapter();

  assert.equal(
    await adapter.execute(pageWithStatus(200)),
    SessionValidationStatus.Active,
  );
  assert.equal(
    await adapter.execute(pageWithStatus(204)),
    SessionValidationStatus.Active,
  );
  assert.equal(
    await adapter.execute(pageWithStatus(401)),
    SessionValidationStatus.Expired,
  );
  assert.equal(
    await adapter.execute(pageWithStatus(403)),
    SessionValidationStatus.Expired,
  );
});

test("YandexFoodSessionValidationAdapter возвращает Unknown для прочих ответов и ошибки сети", async () => {
  const adapter = new YandexFoodSessionValidationAdapter();
  const failingPage = {
    request: {
      get: async () => {
        throw new Error("network failed");
      },
    },
  } as unknown as Page;

  assert.equal(
    await adapter.execute(pageWithStatus(500)),
    SessionValidationStatus.Unknown,
  );
  assert.equal(
    await adapter.execute(failingPage),
    SessionValidationStatus.Unknown,
  );
});
