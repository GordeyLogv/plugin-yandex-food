import type { IYandexFoodCoordinates } from "../yandex-food-addresses/index.js";

export interface IYandexFoodNormalizedAddress {
  fullText: string;
  coordinates: IYandexFoodCoordinates;
}