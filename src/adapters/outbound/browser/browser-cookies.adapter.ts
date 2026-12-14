import { injectable } from "inversify";
import type { Browser, Cookie, Page } from "playwright";

import type { IBrowserCookiesAdapter } from "../../../common/interfaces";

@injectable()
export class BrowserCookiesAdapter implements IBrowserCookiesAdapter {
  async execute(
    browser: Browser,
    page: Page,
    cookies: Cookie[],
  ): Promise<{ browser: Browser; page: Page }> {
    await page.context().addCookies(cookies);

    return { browser, page };
  }
}
