import type { Page } from "playwright";

import type { IYandexFoodProfileAddress } from "./yandex-food-profile-address.interface.js";

export interface IYandexFoodAddressesAdapter {
  execute(page: Page): Promise<IYandexFoodProfileAddress[]>;
}