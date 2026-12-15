import type { Page } from "playwright";

import type { IYandexFoodCoordinates } from "../yandex-food-addresses/index.js";

import type { IYandexFoodMenuNutritionItem } from "./yandex-food-menu-nutrition-item.interface.js";

export interface IYandexFoodMenuAdapter {
  execute(
    page: Page,
    placeSlug: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodMenuNutritionItem[]>;
}
