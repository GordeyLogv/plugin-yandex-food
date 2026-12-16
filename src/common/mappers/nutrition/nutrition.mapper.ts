import type {
  IYandexFoodMenuNutritionItem,
  IYandexFoodNutrition,
} from "../../interfaces";

export function mapNutrition(
  item: IYandexFoodMenuNutritionItem,
): IYandexFoodNutrition | null {
  if (item.nutrients === null) {
    return null;
  }

  return {
    per100g: item.nutrients,
    isEstimated: item.isEstimated,
    sourceDescription: item.sourceDescription,
  };
}
