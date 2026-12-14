import type { Page } from "playwright";

import type { IYandexFoodAuthState } from "./yandex-food-auth-state.interface.js";

export interface IYandexFoodAuthAdapter {
  execute(page: Page): Promise<IYandexFoodAuthState>;
}