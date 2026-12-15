import type { Page } from "playwright";

import type { IYandexFoodCoordinates } from "../yandex-food-addresses/index.js";
import type { IYandexFoodSearchPlace } from "./yandex-food-search-place.interface.js";

export interface IYandexFoodSearchAdapter {
  execute(
    page: Page,
    query: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodSearchPlace[]>;
}