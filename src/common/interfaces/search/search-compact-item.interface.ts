import type { ISearchCompactNutrition } from "./search-compact-nutrition.interface.js";

export interface ISearchCompactItem {
  title: string;
  weightGrams: number | null;
  categoryNames: string[];
  nutrition: ISearchCompactNutrition | null;
}
