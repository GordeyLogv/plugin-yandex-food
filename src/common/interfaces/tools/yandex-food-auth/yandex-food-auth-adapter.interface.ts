import type { Browser, Page } from "playwright";

import type { IYandexFoodAuthState } from "./yandex-food-auth-state.interface.js";

export interface IYandexFoodAuthAdapter {
  execute(browser: Browser, page: Page): Promise<IYandexFoodAuthState>;
}
