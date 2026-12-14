import type { Browser, Cookie, Page } from "playwright";

export interface IBrowserCookiesAdapter {
  execute(
    browser: Browser,
    page: Page,
    cookies: Cookie[],
  ): Promise<{ browser: Browser; page: Page }>;
}
