import type { IYandexFoodSearchPlace } from "./yandex-food-search-place.interface.js";

export interface IYandexFoodSearchResult {
  query: string;
  address: string;
  places: IYandexFoodSearchPlace[];
}