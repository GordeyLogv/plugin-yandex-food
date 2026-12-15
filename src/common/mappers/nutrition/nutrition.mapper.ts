import type {
  IYandexFoodMenuNutritionItem,
  IYandexFoodNutrients,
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
    perPortion: mapPortion(item.nutrients, item.weightGrams),
    isEstimated: item.isEstimated,
    sourceDescription: item.sourceDescription,
  };
}

function mapPortion(
  nutrients: IYandexFoodNutrients,
  weightGrams: number | null,
): IYandexFoodNutrients | null {
  if (weightGrams === null || weightGrams <= 0) {
    return null;
  }

  return {
    calories: scale(nutrients.calories, weightGrams),
    proteins: scale(nutrients.proteins, weightGrams),
    fats: scale(nutrients.fats, weightGrams),
    carbohydrates: scale(nutrients.carbohydrates, weightGrams),
  };
}

function scale(value: number | null, weightGrams: number): number | null {
  return value === null ? null : Math.round((value * weightGrams) / 100 * 100) / 100;
}
