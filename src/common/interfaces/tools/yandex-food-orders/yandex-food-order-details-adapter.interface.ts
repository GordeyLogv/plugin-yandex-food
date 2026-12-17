import type { Page } from "playwright";

import type { IYandexFoodOrderDetails } from "./yandex-food-order-details.interface.js";

export interface IYandexFoodOrderDetailsAdapter {
  execute(page: Page, orderNumber: string): Promise<IYandexFoodOrderDetails>;
}
