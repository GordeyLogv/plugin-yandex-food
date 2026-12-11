import { setTimeout } from "node:timers/promises";

import { injectable } from "inversify";
import { chromium, errors, type Browser, type Page } from "playwright";

import type {
  IYandexFoodAuthState,
  IYandexFoodAuthTool,
} from "../../../../interfaces";

@injectable()
export class YandexFoodAuthTool implements IYandexFoodAuthTool {
  async execute(): Promise<IYandexFoodAuthState> {
    const { browser, page } = await this.openSignInPage();

    try {
      await this.waitForSignIn(page);
      return await this.captureSessionState(page);
    } finally {
      await browser.close();
    }
  }

  private async openSignInPage(): Promise<{ browser: Browser; page: Page }> {
    const browser = await chromium.launch({
      executablePath: "/usr/bin/google-chrome",
      headless: false,
    });

    try {
      const context = await browser.newContext({ locale: "ru-RU" });
      const page = await context.newPage();
      await page.goto("https://passport.yandex.ru/auth", {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });

      return { browser, page };
    } catch (error) {
      await browser.close().catch(() => undefined);
      throw error;
    }
  }

  private async waitForSignIn(page: Page): Promise<void> {
    const context = page.context();
    const deadline = Date.now() + 5 * 60_000;

    while (Date.now() < deadline) {
      if (page.isClosed()) {
        throw new Error("Окно Яндекс ID закрыто до завершения входа");
      }

      const cookies = await context.cookies();
      const hasSession = cookies.some(
        ({ name, value, domain }) =>
          name === "Session_id" &&
          value.length > 0 &&
          (domain === "yandex.ru" || domain.endsWith(".yandex.ru")),
      );

      if (hasSession) {
        return;
      }

      await setTimeout(1_000);
    }

    throw new Error("Время ожидания входа в Яндекс ID истекло");
  }

  private async captureSessionState(page: Page): Promise<IYandexFoodAuthState> {
    try {
      await page.waitForLoadState("networkidle", { timeout: 15_000 });
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) {
        throw error;
      }
    }

    return page.context().storageState({ indexedDB: true });
  }
}
