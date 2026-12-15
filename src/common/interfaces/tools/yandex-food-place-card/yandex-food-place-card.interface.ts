import type { IYandexFoodPlaceDelivery } from "../yandex-food-search/index.js";

export interface IYandexFoodPlaceCard {
  delivery: IYandexFoodPlaceDelivery | null;
  rating: number | null;
  ratingCount: number | null;
}
