import assert from "node:assert/strict";
import { test } from "node:test";

import type { Browser, Cookie, Page } from "playwright";

import {
  BrowserCloseAdapter,
  BrowserCookiesAdapter,
} from "../adapters/outbound/browser";

test("BrowserCloseAdapter вызывает close один раз и проглатывает ошибку закрытия", async () => {
  const adapter = new BrowserCloseAdapter();
  let closeCalls = 0;
  const browser = {
    close: async () => {
      closeCalls += 1;
    },
  } as unknown as Browser;

  await adapter.execute(browser);
  assert.equal(closeCalls, 1);

  const failingBrowser = {
    close: async () => {
      throw new Error("close failed");
    },
  } as unknown as Browser;

  await assert.doesNotReject(() => adapter.execute(failingBrowser));
});

test("BrowserCookiesAdapter передаёт куки в context и возвращает те же browser и page", async () => {
  const adapter = new BrowserCookiesAdapter();
  const browser = {} as unknown as Browser;
  const cookies = [
    {
      name: "Session_id",
      value: "session",
      domain: ".yandex.ru",
      path: "/",
    },
  ] as Cookie[];
  let addedCookies: Cookie[] | null = null;
  const page = {
    context: () => ({
      addCookies: async (received: Cookie[]) => {
        addedCookies = received;
      },
    }),
  } as unknown as Page;

  const result = await adapter.execute(browser, page, cookies);

  assert.equal(result.browser, browser);
  assert.equal(result.page, page);
  assert.equal(addedCookies, cookies);
});

test("BrowserCookiesAdapter пробрасывает ошибку addCookies", async () => {
  const adapter = new BrowserCookiesAdapter();
  const error = new Error("addCookies failed");
  const browser = {} as unknown as Browser;
  const page = {
    context: () => ({
      addCookies: async () => {
        throw error;
      },
    }),
  } as unknown as Page;

  await assert.rejects(
    () => adapter.execute(browser, page, []),
    (received: unknown) => received === error,
  );
});
