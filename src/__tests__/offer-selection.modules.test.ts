import assert from "node:assert/strict";
import { test } from "node:test";

import {
  OfferSelectionStrategyEnum,
} from "../common/enums";
import type {
  ICandidateData,
  IScoredCandidate,
} from "../common/tools/offer-selection/scoring.js";
import {
  calculatePortionNutrients,
  hasAnomalousPrice,
  hasAnomalousWeight,
  hasPlausibleNutrition,
  hasRequiredNutrition,
  isSemiFinished,
  requiresNutrition,
} from "../common/tools/offer-selection/gates.js";
import {
  getQueryTokens,
  matchesText,
  normalizeText,
} from "../common/tools/offer-selection/matching.js";
import {
  calculateTotalPrice,
  getAverageDeliveryMinutes,
  getDiscountPercent,
} from "../common/tools/offer-selection/pricing.js";
import {
  getRelevance,
  relevanceRank,
  type TRelevanceKind,
} from "../common/tools/offer-selection/relevance.js";
import {
  compare,
  scoreCandidates,
  toSelectedOffer,
} from "../common/tools/offer-selection/scoring.js";
import {
  delivery,
  metrics,
  nutrition,
  nutrients,
  searchItem,
  searchPlace,
} from "./offer-selection.fixtures.js";

test("matching нормализует текст и отбирает значимые токены запроса", () => {
  assert.equal(normalizeText(" Ёлка, 2!"), "елка 2");
  assert.deepEqual(
    getQueryTokens("Бургер, бургер и ещё 2 соусных"),
    ["бургер", "соусных"],
  );
  assert.deepEqual(getQueryTokens("Всё для борща"), ["борща"]);
});

test("matchesText сопоставляет слова категории по правилам основы и окончания", () => {
  assert.equal(matchesText("сырники", "сыр"), false);
  assert.equal(matchesText("сырок", "сыр"), true);
  assert.equal(matchesText("бургеры и роллы", "бургер"), true);
  assert.equal(matchesText("чизбургер", "бургер"), true);
});

test("getRelevance требует совпадения всех токенов и классифицирует совпадение", () => {
  assert.equal(
    getRelevance(searchItem({ title: "Сырники", categoryNames: [] }), ["сыр"]),
    null,
  );
  assert.equal(getRelevance(searchItem({ title: "Сырники" }), []), null);
  assert.equal(
    getRelevance(
      searchItem({ title: "Свекольный суп", categoryNames: ["Борщ"] }),
      ["борщ"],
    ),
    "category-only",
  );
  assert.equal(
    getRelevance(
      searchItem({ title: "Обычное блюдо", categoryNames: ["Бургеры и роллы"] }),
      ["бургер"],
    ),
    "category-only",
  );
  assert.equal(
    getRelevance(
      searchItem({ title: "Бургерный соус", categoryNames: [] }),
      ["бургер"],
    ),
    "title-prefix",
  );
  assert.equal(
    getRelevance(
      searchItem({ title: "Чизбургер", categoryNames: [] }),
      ["бургер"],
    ),
    "title-only",
  );
  assert.equal(
    getRelevance(
      searchItem({ title: "Куриная грудка", categoryNames: [] }),
      ["куриная", "грудка"],
    ),
    "title-only",
  );
  assert.equal(
    getRelevance(
      searchItem({ title: "Куриная грудка", categoryNames: ["Куриная"] }),
      ["куриная", "грудка"],
    ),
    "title-and-category",
  );

  const ranks: Array<[TRelevanceKind, number]> = [
    ["title-and-category", 3],
    ["title-only", 3],
    ["title-prefix", 2],
    ["category-only", 1],
  ];
  for (const [kind, rank] of ranks) {
    assert.equal(relevanceRank(kind), rank);
  }
});

test("гейты отклоняют аномальные цену, вес и полуфабрикаты на границах", () => {
  assert.equal(
    hasAnomalousPrice(searchItem({ priceValue: 100, oldPriceValue: 1000 })),
    false,
  );
  assert.equal(
    hasAnomalousPrice(searchItem({ priceValue: 50, oldPriceValue: 1000 })),
    true,
  );
  assert.equal(
    hasAnomalousPrice(searchItem({ priceValue: 49, oldPriceValue: null })),
    true,
  );
  assert.equal(
    hasAnomalousPrice(searchItem({ priceValue: 50, oldPriceValue: null })),
    false,
  );
  assert.equal(
    hasAnomalousPrice(searchItem({ priceValue: null })),
    false,
  );

  assert.equal(hasAnomalousWeight(searchItem({ weightGrams: 4.9 })), true);
  assert.equal(hasAnomalousWeight(searchItem({ weightGrams: 5 })), false);
  assert.equal(hasAnomalousWeight(searchItem({ weightGrams: 1200 })), false);
  assert.equal(hasAnomalousWeight(searchItem({ weightGrams: 1201 })), true);
  assert.equal(hasAnomalousWeight(searchItem({ weightGrams: null })), false);

  assert.equal(isSemiFinished(searchItem({ title: "Пельмени замороженные" })), true);
  assert.equal(
    isSemiFinished(searchItem({ title: "Борщ", categoryNames: ["Полуфабрикаты"] })),
    true,
  );
  assert.equal(
    isSemiFinished(searchItem({ title: "Борщ", categoryNames: ["Супы"] })),
    false,
  );
});

test("гейты нутриентов учитывают стратегию, пороги и расчёт порции", () => {
  assert.equal(requiresNutrition(OfferSelectionStrategyEnum.BestValue), false);
  assert.equal(requiresNutrition(OfferSelectionStrategyEnum.ProteinLight), true);
  assert.equal(requiresNutrition(OfferSelectionStrategyEnum.ProteinValue), true);

  assert.equal(
    hasRequiredNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ proteins: 4, calories: 1 }) }) }),
      OfferSelectionStrategyEnum.ProteinLight,
    ),
    true,
  );
  assert.equal(
    hasRequiredNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ proteins: 4, calories: null }) }) }),
      OfferSelectionStrategyEnum.ProteinLight,
    ),
    false,
  );
  assert.equal(
    hasRequiredNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ proteins: 3.9, calories: 100 }) }) }),
      OfferSelectionStrategyEnum.ProteinValue,
    ),
    false,
  );
  assert.equal(
    hasRequiredNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ proteins: 4, calories: null }) }) }),
      OfferSelectionStrategyEnum.ProteinValue,
    ),
    true,
  );
  assert.equal(
    hasRequiredNutrition(
      searchItem({ nutrition: null }),
      OfferSelectionStrategyEnum.ProteinValue,
    ),
    false,
  );

  assert.equal(
    hasPlausibleNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ proteins: 35 }) }) }),
    ),
    true,
  );
  assert.equal(
    hasPlausibleNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ proteins: 35.1 }) }) }),
    ),
    false,
  );
  assert.equal(
    hasPlausibleNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ calories: 600 }) }) }),
    ),
    true,
  );
  assert.equal(
    hasPlausibleNutrition(
      searchItem({ nutrition: nutrition({ per100g: nutrients({ calories: 600.1 }) }) }),
    ),
    false,
  );
  assert.equal(
    hasPlausibleNutrition(
      searchItem({
        nutrition: nutrition({
          per100g: nutrients({ proteins: 30, fats: 30, carbohydrates: 40 }),
        }),
      }),
    ),
    true,
  );
  assert.equal(
    hasPlausibleNutrition(
      searchItem({
        nutrition: nutrition({
          per100g: nutrients({ proteins: 30, fats: 30, carbohydrates: 40.1 }),
        }),
      }),
    ),
    false,
  );
  assert.equal(
    hasPlausibleNutrition(
      searchItem({
        nutrition: nutrition({
          per100g: nutrients({ proteins: 30, fats: null, carbohydrates: null }),
        }),
      }),
    ),
    true,
  );
  assert.equal(hasPlausibleNutrition(searchItem({ nutrition: null })), true);

  assert.deepEqual(
    calculatePortionNutrients(searchItem({
      weightGrams: 250,
      nutrition: nutrition({ per100g: nutrients({ proteins: 10, calories: 100 }) }),
    })),
    { proteinsPortion: 25, caloriesPortion: 250 },
  );
  assert.deepEqual(
    calculatePortionNutrients(searchItem({ weightGrams: null })),
    { proteinsPortion: null, caloriesPortion: null },
  );
  assert.deepEqual(
    calculatePortionNutrients(searchItem({ nutrition: null })),
    { proteinsPortion: null, caloriesPortion: null },
  );
  assert.deepEqual(
    calculatePortionNutrients(searchItem({
      weightGrams: 250,
      nutrition: nutrition({ per100g: nutrients({ proteins: null, calories: 100 }) }),
    })),
    { proteinsPortion: null, caloriesPortion: 250 },
  );
});

test("pricing рассчитывает минимальный заказ, доставку, доплату и скидку", () => {
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({ deliveryInfo: delivery({ minimalOrderCost: 500 }) }),
      searchItem({ priceValue: 300 }),
    ),
    { totalPrice: 600, deliveryCost: 100 },
  );
  assert.equal(
    calculateTotalPrice(
      searchPlace({ deliveryInfo: delivery({ steps: [] }) }),
      searchItem({ priceValue: 300 }),
    ),
    null,
  );
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({
        deliveryInfo: delivery({
          steps: [{ minOrderCost: 0, maxOrderCost: 300, deliveryCost: 50 }],
        }),
      }),
      searchItem({ priceValue: 300 }),
    ),
    { totalPrice: 350, deliveryCost: 50 },
  );
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({
        deliveryInfo: delivery({
          steps: [{ minOrderCost: 0, maxOrderCost: 300, deliveryCost: 50 }],
        }),
      }),
      searchItem({ priceValue: 301 }),
    ),
    { totalPrice: 351, deliveryCost: 50 },
  );
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({
        deliveryInfo: delivery({
          steps: [{ minOrderCost: 0, maxOrderCost: null, deliveryCost: 0 }],
          freeDeliveryFrom: 500,
        }),
      }),
      searchItem({ priceValue: 500 }),
    ),
    { totalPrice: 500, deliveryCost: 0 },
  );
  assert.equal(
    calculateTotalPrice(
      searchPlace({ deliveryInfo: delivery({ steps: [], freeDeliveryFrom: 500 }) }),
      searchItem({ priceValue: 499 }),
    ),
    null,
  );
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({
        deliveryInfo: delivery({
          steps: [{ minOrderCost: 0, maxOrderCost: null, deliveryCost: 0 }],
          smallOrderFee: { amount: 100, threshold: 500 },
        }),
      }),
      searchItem({ priceValue: 300 }),
    ),
    { totalPrice: 400, deliveryCost: 0 },
  );
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({
        deliveryInfo: delivery({
          steps: [{ minOrderCost: 0, maxOrderCost: null, deliveryCost: 0 }],
          smallOrderFee: { amount: 100, threshold: 500 },
        }),
      }),
      searchItem({ priceValue: 500 }),
    ),
    { totalPrice: 500, deliveryCost: 0 },
  );
  assert.deepEqual(
    calculateTotalPrice(
      searchPlace({
        deliveryInfo: delivery({
          steps: [{ minOrderCost: 0, maxOrderCost: null, deliveryCost: 0 }],
        }),
      }),
      searchItem({ priceValue: 0 }),
    ),
    { totalPrice: 1, deliveryCost: 0 },
  );
  assert.equal(
    calculateTotalPrice(searchPlace({ deliveryInfo: null }), searchItem()),
    null,
  );
  assert.equal(
    calculateTotalPrice(searchPlace(), searchItem({ priceValue: null })),
    null,
  );

  assert.equal(getDiscountPercent(150, null), 0);
  assert.equal(getDiscountPercent(100, 100), 0);
  assert.equal(getDiscountPercent(150, 200), 25);
  assert.equal(getAverageDeliveryMinutes(null), null);
  assert.equal(
    getAverageDeliveryMinutes(delivery({ deliveryMinutes: null })),
    null,
  );
  assert.equal(
    getAverageDeliveryMinutes(delivery({ deliveryMinutes: { min: 30, max: 60 } })),
    45,
  );
});

function candidateData(
  overrides: Partial<ICandidateData> = {},
): ICandidateData {
  return {
    place: searchPlace(),
    item: searchItem(),
    metrics: metrics(),
    relevanceKind: "title-only",
    ...overrides,
  };
}

function scored(options: {
  relevanceKind?: TRelevanceKind;
  base?: number;
  totalPrice?: number;
  rating?: number | null;
  ratingCount?: number | null;
  weightGrams?: number | null;
  proteinsPortion?: number | null;
  slug?: string;
  publicId?: string | null;
} = {}): IScoredCandidate {
  return {
    place: searchPlace({ slug: options.slug ?? "a" }),
    item: searchItem({ publicId: options.publicId ?? "1" }),
    metrics: metrics({
      totalPrice: options.totalPrice ?? 100,
      rating: options.rating === undefined ? 4.5 : options.rating,
      ratingCount: options.ratingCount === undefined ? 10 : options.ratingCount,
      weightGrams: options.weightGrams === undefined ? 200 : options.weightGrams,
      proteinsPortion: options.proteinsPortion === undefined
        ? 20
        : options.proteinsPortion,
    }),
    relevanceKind: options.relevanceKind ?? "title-only",
    score: { base: options.base ?? 1 },
  };
}

test("scoring применяет формулы стратегий", () => {
  const bestValue = scoreCandidates(
    [candidateData({
      metrics: metrics({ weightGrams: 200, totalPrice: 100 }),
    })],
    OfferSelectionStrategyEnum.BestValue,
  );
  assert.equal(bestValue[0]?.score.base, 2);

  const proteinLight = scoreCandidates(
    [candidateData({
      metrics: metrics({ proteins100: 10, calories100: 100, totalPrice: 100 }),
    })],
    OfferSelectionStrategyEnum.ProteinLight,
  );
  assert.equal(proteinLight[0]?.score.base, 0.001);

  const proteinValue = scoreCandidates(
    [candidateData({
      metrics: metrics({ proteinsPortion: 25, totalPrice: 100 }),
    })],
    OfferSelectionStrategyEnum.ProteinValue,
  );
  assert.equal(proteinValue[0]?.score.base, 0.25);

  const missing = scoreCandidates(
    [candidateData({
      metrics: metrics({ proteins100: null, calories100: null, totalPrice: 100 }),
    })],
    OfferSelectionStrategyEnum.ProteinLight,
  );
  assert.equal(missing[0]?.score.base, 0);
});

test("compare применяет лестницу тай-брейков", () => {
  const best = OfferSelectionStrategyEnum.BestValue;

  assert.ok(
    compare(scored({ relevanceKind: "title-only" }), scored({ relevanceKind: "category-only" }), best) < 0,
  );
  assert.ok(compare(scored({ base: 2 }), scored({ base: 1 }), best) < 0);
  assert.ok(compare(scored({ weightGrams: 300 }), scored({ weightGrams: 200 }), best) < 0);
  assert.ok(
    compare(
      scored({ proteinsPortion: 30 }),
      scored({ proteinsPortion: 20 }),
      OfferSelectionStrategyEnum.ProteinLight,
    ) < 0,
  );
  assert.ok(
    compare(
      scored({ proteinsPortion: 30 }),
      scored({ proteinsPortion: 20 }),
      OfferSelectionStrategyEnum.ProteinValue,
    ) < 0,
  );
  assert.ok(compare(scored({ totalPrice: 100 }), scored({ totalPrice: 200 }), best) < 0);
  assert.ok(compare(scored({ rating: 5 }), scored({ rating: 4 }), best) < 0);
  assert.ok(compare(scored({ rating: 4 }), scored({ rating: null }), best) < 0);
  assert.ok(
    compare(scored({ ratingCount: 100 }), scored({ ratingCount: 10 }), best) < 0,
  );
  assert.ok(
    compare(scored({ ratingCount: 10 }), scored({ ratingCount: null }), best) < 0,
  );
  assert.ok(compare(scored({ slug: "a" }), scored({ slug: "b" }), best) < 0);
});

test("toSelectedOffer убирает items у места и сохраняет остальные данные", () => {
  const candidate = scored({ base: 2 });
  const selected = toSelectedOffer(candidate);

  assert.equal("items" in selected.place, false);
  assert.equal(selected.place.slug, "a");
  assert.equal(selected.item, candidate.item);
  assert.equal(selected.metrics, candidate.metrics);
  assert.equal(selected.score, candidate.score);
});
