import type { IYandexFoodNutrients } from "../tools";

export interface ISearchCompactNutrition {
  per100g: IYandexFoodNutrients;
  isEstimated: boolean;
}
