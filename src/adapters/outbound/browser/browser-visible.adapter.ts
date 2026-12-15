import { injectable } from "inversify";
import { chromium, type Browser, type Page } from "playwright";

import type { IBrowserAdapter } from "../../../common/interfaces";

@injectable()
export class BrowserVisibleAdapter implements IBrowserAdapter {
  async execute(): Promise<{ browser: Browser; page: Page }> {
    const browser = await chromium.launch({
      headless: false,
    });

    try {
      const context = await browser.newContext({ locale: "ru-RU" });
      const page = await context.newPage();

      return { browser, page };
    } catch (error) {
      await browser.close().catch(() => undefined);
      throw error;
    }
  }
}
