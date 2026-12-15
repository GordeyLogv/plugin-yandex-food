import type { IYandexFoodCoordinates } from "../yandex-food-addresses/index.js";

import type { IYandexFoodSearchPlace } from "./yandex-food-search-place.interface.js";

export interface IYandexFoodSearchResult {
  query: string;
  address: string;
  coordinates: IYandexFoodCoordinates;
  places: IYandexFoodSearchPlace[];
}
