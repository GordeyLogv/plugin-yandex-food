import { OfferSelectionStrategyEnum } from "../../enums";

import type { IYandexFoodSearchItem } from "../../interfaces";

import { normalizeText } from "./matching.js";
import { getDiscountPercent } from "./pricing.js";

const MAX_NUTRIENT_MASS_GRAMS = 100;
const MAX_PROTEIN_GRAMS = 35;
const MAX_CALORIES_PER_100G = 600;
const MIN_PROTEIN_PER_100G = 4;
const MAX_ANOMALOUS_DISCOUNT_PERCENT = 90;
const MIN_ANOMALOUS_PRICE = 50;
const MIN_PLAUSIBLE_WEIGHT_GRAMS = 5;
const MAX_PLAUSIBLE_WEIGHT_GRAMS = 1_200;
export const MIN_PROTEIN_PORTION_GRAMS = 20;

const SEMI_FINISHED_MARKERS = ["заморож", "охлажд", "полуфабр", "вари"];

export interface IPortionNutrients {
  proteinsPortion: number | null;
  caloriesPortion: number | null;
}

export function hasAnomalousPrice(item: IYandexFoodSearchItem): boolean {
  if (item.priceValue === null) {
    return false;
  }

  const discountPercent = getDiscountPercent(
    item.priceValue,
    item.oldPriceValue,
  );

  return (
    discountPercent > MAX_ANOMALOUS_DISCOUNT_PERCENT ||
    (item.oldPriceValue === null && item.priceValue < MIN_ANOMALOUS_PRICE)
  );
}

export function hasAnomalousWeight(item: IYandexFoodSearchItem): boolean {
  return (
    item.weightGrams !== null &&
    (item.weightGrams < MIN_PLAUSIBLE_WEIGHT_GRAMS ||
      item.weightGrams > MAX_PLAUSIBLE_WEIGHT_GRAMS)
  );
}

export function isSemiFinished(item: IYandexFoodSearchItem): boolean {
  const words = [
    ...normalizeText(item.title).split(" "),
    ...item.categoryNames.flatMap((category) =>
      normalizeText(category).split(" "),
    ),
  ];

  return words.some((word) =>
    SEMI_FINISHED_MARKERS.some((marker) => word.startsWith(marker)),
  );
}

export function requiresNutrition(
  strategy: OfferSelectionStrategyEnum,
): boolean {
  return strategy !== OfferSelectionStrategyEnum.BestValue;
}

export function hasRequiredNutrition(
  item: IYandexFoodSearchItem,
  strategy: OfferSelectionStrategyEnum,
): boolean {
  const nutrition = item.nutrition;

  if (nutrition === null) {
    return false;
  }

  const { proteins, calories } = nutrition.per100g;

  if (proteins === null || proteins < MIN_PROTEIN_PER_100G) {
    return false;
  }

  return strategy === OfferSelectionStrategyEnum.ProteinLight
    ? calories !== null && calories > 0
    : true;
}

export function hasPlausibleNutrition(item: IYandexFoodSearchItem): boolean {
  const nutrients = item.nutrition?.per100g;

  if (nutrients === undefined || nutrients.proteins === null) {
    return true;
  }

  if (nutrients.proteins > MAX_PROTEIN_GRAMS) {
    return false;
  }

  if (
    nutrients.calories !== null &&
    nutrients.calories > MAX_CALORIES_PER_100G
  ) {
    return false;
  }

  if (nutrients.fats === null || nutrients.carbohydrates === null) {
    return true;
  }

  return (
    nutrients.proteins + nutrients.fats + nutrients.carbohydrates <=
    MAX_NUTRIENT_MASS_GRAMS
  );
}

export function calculatePortionNutrients(
  item: IYandexFoodSearchItem,
): IPortionNutrients {
  const weight = item.weightGrams;
  const nutrients = item.nutrition?.per100g;

  if (weight === null || nutrients === undefined) {
    return { proteinsPortion: null, caloriesPortion: null };
  }

  return {
    proteinsPortion:
      nutrients.proteins === null
        ? null
        : Math.round((nutrients.proteins * weight) / 10) / 10,
    caloriesPortion:
      nutrients.calories === null
        ? null
        : Math.round((nutrients.calories * weight) / 10) / 10,
  };
}
