import type { Browser, Page } from "playwright";

import type { SessionValidationStatus } from "../../../enums";

import type { IYandexFoodAuthState } from "../yandex-food-auth";

export interface IYandexFoodSessionValidationAdapter {
  execute(browser: Browser, page: Page, state: IYandexFoodAuthState): Promise<SessionValidationStatus>;
}
