import type { Page } from "playwright";

import type { SessionValidationStatus } from "../../../enums";

export interface IYandexFoodSessionValidationAdapter {
  execute(page: Page): Promise<SessionValidationStatus>;
}