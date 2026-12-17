import type { IYandexFoodNutrients } from "../yandex-food-search/index.js";

export interface IYandexFoodMenuNutritionItem {
  publicId: string | null;
  weightGrams: number | null;
  nutrients: IYandexFoodNutrients | null;
  isEstimated: boolean;
  sourceDescription: string | null;
  categoryNames: string[];
  menuItemId: number | null;
}
