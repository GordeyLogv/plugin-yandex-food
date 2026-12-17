import type { Page } from "playwright";

import type { IYandexFoodCartInput } from "./yandex-food-cart-input.interface.js";
import type { IYandexFoodCartResult } from "./yandex-food-cart-result.interface.js";

export interface IYandexFoodCartAdapter {
  execute(
    page: Page,
    input: IYandexFoodCartInput,
  ): Promise<IYandexFoodCartResult>;
}
