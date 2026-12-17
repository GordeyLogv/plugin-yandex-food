import type { Page } from "playwright";

import type { IYandexFoodOrdersPage } from "./yandex-food-orders-page.interface.js";

export interface IYandexFoodOrdersAdapter {
  execute(page: Page, cursor?: string): Promise<IYandexFoodOrdersPage>;
}
