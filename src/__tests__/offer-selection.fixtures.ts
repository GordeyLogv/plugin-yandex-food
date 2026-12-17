import type {
  IOfferSelectionMetrics,
  IYandexFoodNutrition,
  IYandexFoodNutrients,
  IYandexFoodPlaceDelivery,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../common/interfaces";

export function nutrients(
  overrides: Partial<IYandexFoodNutrients> = {},
): IYandexFoodNutrients {
  return {
    calories: 100,
    proteins: 10,
    fats: 5,
    carbohydrates: 10,
    ...overrides,
  };
}

export function nutrition(
  overrides: Partial<IYandexFoodNutrition> = {},
): IYandexFoodNutrition {
  return {
    per100g: nutrients(),
    isEstimated: false,
    sourceDescription: null,
    ...overrides,
  };
}

export function delivery(
  overrides: Partial<IYandexFoodPlaceDelivery> = {},
): IYandexFoodPlaceDelivery {
  return {
    minimalOrderCost: null,
    freeDeliveryFrom: null,
    steps: [{ minOrderCost: 0, maxOrderCost: null, deliveryCost: 100 }],
    smallOrderFee: null,
    serviceFee: null,
    deliveryMinutes: { min: 30, max: 60 },
    conditionsText: null,
    promos: [],
    ...overrides,
  };
}

export function searchItem(
  overrides: Partial<IYandexFoodSearchItem> = {},
): IYandexFoodSearchItem {
  return {
    id: "item-1",
    publicId: "item-1",
    title: "Бургер",
    price: "300 ₽",
    priceValue: 300,
    oldPrice: null,
    oldPriceValue: null,
    priceDiscount: null,
    weight: "200 г",
    weightGrams: 200,
    categoryNames: ["Бургеры"],
    pictureUrl: null,
    nutrition: nutrition(),
    menuItemId: null,
    ...overrides,
  };
}

export function searchPlace(
  overrides: Partial<IYandexFoodSearchPlace> = {},
): IYandexFoodSearchPlace {
  return {
    slug: "place-1",
    brandSlug: null,
    title: "Кафе",
    business: null,
    available: true,
    availableTo: null,
    url: null,
    delivery: "fast",
    priceCategory: null,
    tags: [],
    lowerMeta: [],
    pictureUrl: null,
    rating: 4.5,
    ratingCount: 100,
    deliveryInfo: delivery(),
    items: [searchItem()],
    ...overrides,
  };
}

export function metrics(
  overrides: Partial<IOfferSelectionMetrics> = {},
): IOfferSelectionMetrics {
  return {
    price: 300,
    oldPrice: null,
    discountPercent: 0,
    totalPrice: 400,
    deliveryCost: 100,
    weightGrams: 200,
    proteins100: 10,
    calories100: 100,
    proteinsPortion: 20,
    caloriesPortion: 200,
    deliveryMinutes: 45,
    rating: 4.5,
    ratingCount: 100,
    ...overrides,
  };
}
