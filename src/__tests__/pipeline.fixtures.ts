import type { Browser, Cookie, Page } from "playwright";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
} from "../common/interfaces";

export function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

export interface IPipelineBrowserHarness {
  browser: Browser;
  page: Page;
  authorizedBrowser: Browser;
  authorizedPage: Page;
  cookies: Cookie[];
  calls: string[];
  closedBrowsers: Browser[];
  cookieCalls: Array<{
    browser: Browser;
    page: Page;
    cookies: Cookie[];
  }>;
  browserAdapter(handlers?: Partial<IBrowserAdapter>): IBrowserAdapter;
  cookiesAdapter(
    handlers?: Partial<IBrowserCookiesAdapter>,
  ): IBrowserCookiesAdapter;
  closeAdapter(handlers?: Partial<IBrowserCloseAdapter>): IBrowserCloseAdapter;
}

export function createPipelineBrowserHarness(): IPipelineBrowserHarness {
  const browser = {} as Browser;
  const page = {} as Page;
  const authorizedBrowser = {} as Browser;
  const authorizedPage = {} as Page;
  const cookies = [
    {
      name: "Session_id",
      value: "session",
      domain: ".yandex.ru",
      path: "/",
    },
  ] as Cookie[];
  const calls: string[] = [];
  const closedBrowsers: Browser[] = [];
  const cookieCalls: IPipelineBrowserHarness["cookieCalls"] = [];

  return {
    browser,
    page,
    authorizedBrowser,
    authorizedPage,
    cookies,
    calls,
    closedBrowsers,
    cookieCalls,
    browserAdapter(handlers = {}) {
      return {
        execute:
          handlers.execute ??
          (async () => {
            calls.push("browser");
            return { browser, page };
          }),
      };
    },
    cookiesAdapter(handlers = {}) {
      return {
        execute:
          handlers.execute ??
          (async (receivedBrowser, receivedPage, receivedCookies) => {
            calls.push("cookies");
            cookieCalls.push({
              browser: receivedBrowser,
              page: receivedPage,
              cookies: receivedCookies,
            });
            return { browser: authorizedBrowser, page: authorizedPage };
          }),
      };
    },
    closeAdapter(handlers = {}) {
      return {
        execute:
          handlers.execute ??
          (async (closedBrowser) => {
            calls.push("close");
            closedBrowsers.push(closedBrowser);
          }),
      };
    },
  };
}
