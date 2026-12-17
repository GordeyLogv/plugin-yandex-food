import type { IYandexFoodNutrition } from "./yandex-food-nutrition.interface.js";

export interface IYandexFoodSearchItem {
  id: string;
  publicId: string | null;
  title: string;
  price: string;
  priceValue: number | null;
  oldPrice: string | null;
  oldPriceValue: number | null;
  priceDiscount: string | null;
  weight: string | null;
  weightGrams: number | null;
  categoryNames: string[];
  pictureUrl: string | null;
  nutrition: IYandexFoodNutrition | null;
  menuItemId: number | null;
}
