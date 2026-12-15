export interface IYandexFoodNutrients {
  calories: number | null;
  proteins: number | null;
  fats: number | null;
  carbohydrates: number | null;
}

export interface IYandexFoodNutrition {
  per100g: IYandexFoodNutrients;
  perPortion: IYandexFoodNutrients | null;
  isEstimated: boolean;
  sourceDescription: string | null;
}
