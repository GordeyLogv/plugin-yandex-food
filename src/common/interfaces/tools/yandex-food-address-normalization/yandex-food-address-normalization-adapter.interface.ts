import type { Page } from "playwright";

import type { IYandexFoodNormalizedAddress } from "./yandex-food-normalized-address.interface.js";

export interface IYandexFoodAddressNormalizationAdapter {
  execute(page: Page, address: string): Promise<IYandexFoodNormalizedAddress>;
}