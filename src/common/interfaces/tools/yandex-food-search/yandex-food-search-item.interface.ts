import type { IYandexFoodNutrition } from "./yandex-food-nutrition.interface.js";

export interface IYandexFoodSearchItem {
  id: string;
  publicId: string | null;
  title: string;
  price: string;
  oldPrice: string | null;
  priceDiscount: string | null;
  weight: string | null;
  pictureUrl: string | null;
  nutrition: IYandexFoodNutrition | null;
}
