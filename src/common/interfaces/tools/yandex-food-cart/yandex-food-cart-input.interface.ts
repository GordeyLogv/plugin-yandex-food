import type { IYandexFoodCoordinates } from "../yandex-food-addresses/index.js";

export interface IYandexFoodCartInput {
  placeSlug: string;
  placeBusiness: string;
  itemId: number;
  quantity: 1;
  coordinates: IYandexFoodCoordinates;
}
