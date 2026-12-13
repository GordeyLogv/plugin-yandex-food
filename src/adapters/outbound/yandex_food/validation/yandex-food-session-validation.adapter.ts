import { injectable } from "inversify";
import type { Browser, Page } from "playwright";

import type {
  IYandexFoodAuthState,
  IYandexFoodSessionValidationAdapter,
} from "../../../../common/interfaces";

import { SessionValidationStatus } from "../../../../common/enums";

// Точный адрес запроса корзины определяется экспериментально:
// открыть Яндекс Еду в браузере, DevTools → Network, найти запрос корзины.
const SESSION_CHECK_URL = "https://eda.yandex.ru/api/v2/cart";

@injectable()
export class YandexFoodSessionValidationAdapter implements IYandexFoodSessionValidationAdapter {
  async execute(browser: Browser, page: Page, state: IYandexFoodAuthState): Promise<SessionValidationStatus> {
    try {
      await this.applySessionState(page, state);
      return await this.requestSessionResource(page);
    } finally {
      await browser.close();
    }
  }

  private async applySessionState(page: Page, state: IYandexFoodAuthState): Promise<void> {
    await page.context().addCookies(state.cookies);
  }

  private async requestSessionResource(page: Page): Promise<SessionValidationStatus> {
    try {
      const response = await page.request.get(SESSION_CHECK_URL, { failOnStatusCode: false });
      const status = response.status();

      return status >= 200 && status < 300
        ? SessionValidationStatus.Active
        : status === 401 || status === 403
          ? SessionValidationStatus.Expired
          : SessionValidationStatus.Unknown;
    } catch {
      return SessionValidationStatus.Unknown;
    }
  }
}
