import assert from "node:assert/strict";
import { test } from "node:test";

import {
  OfferRejectionReasonEnum,
  OfferSelectionStrategyEnum,
} from "../common/enums";
import type {
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../common/interfaces";
import { OfferSelectionTool } from "../common/tools/offer-selection";
import {
  delivery,
  nutrients,
  nutrition,
  searchItem,
  searchPlace,
} from "./offer-selection.fixtures.js";

test("OfferSelectionTool возвращает пустую воронку для пустого ввода", () => {
  const tool = new OfferSelectionTool();
  const result = tool.execute([], OfferSelectionStrategyEnum.BestValue, "бургер");

  assert.deepEqual(result, {
    offers: [],
    stats: {
      places: 0,
      offers: 0,
      considered: 0,
      rejected: { total: 0, byReason: {} },
    },
  });
});

test("OfferSelectionTool отклоняет все блюда как NotRelevant при пустом запросе", () => {
  const tool = new OfferSelectionTool();
  const result = tool.execute(
    [searchPlace()],
    OfferSelectionStrategyEnum.BestValue,
    "",
  );

  assert.deepEqual(result.offers, []);
  assert.equal(result.stats.rejected.total, 1);
  assert.equal(
    result.stats.rejected.byReason[OfferRejectionReasonEnum.NotRelevant],
    1,
  );
});

test("OfferSelectionTool применяет гейты в заданном порядке и возвращает все причины отказа", () => {
  const tool = new OfferSelectionTool();
  const strategy = OfferSelectionStrategyEnum.ProteinValue;

  const cases: Array<{
    name: string;
    reason: OfferRejectionReasonEnum;
    place?: Partial<IYandexFoodSearchPlace>;
    item?: Partial<IYandexFoodSearchItem>;
    strategy?: OfferSelectionStrategyEnum;
  }> = [
    {
      name: "NotRelevant раньше SemiFinished и Unavailable",
      reason: OfferRejectionReasonEnum.NotRelevant,
      place: { available: false },
      item: { title: "Пельмени замороженные", categoryNames: [] },
    },
    {
      name: "SemiFinished раньше Unavailable",
      reason: OfferRejectionReasonEnum.SemiFinished,
      place: { available: false },
      item: { title: "Бургер замороженный", categoryNames: [] },
    },
    {
      name: "Unavailable раньше NoPrice",
      reason: OfferRejectionReasonEnum.Unavailable,
      place: { available: false },
      item: { priceValue: null },
    },
    {
      name: "NoPrice",
      reason: OfferRejectionReasonEnum.NoPrice,
      item: { priceValue: null },
    },
    {
      name: "BelowMinimalOrder раньше AnomalousPrice",
      reason: OfferRejectionReasonEnum.BelowMinimalOrder,
      place: {
        deliveryInfo: delivery({ minimalOrderCost: 500 }),
      },
      item: { priceValue: 40, oldPriceValue: null },
    },
    {
      name: "AnomalousPrice",
      reason: OfferRejectionReasonEnum.AnomalousPrice,
      item: { priceValue: 50, oldPriceValue: 1000 },
    },
    {
      name: "AnomalousWeight",
      reason: OfferRejectionReasonEnum.AnomalousWeight,
      item: { weightGrams: 4.9 },
    },
    {
      name: "NoWeight",
      reason: OfferRejectionReasonEnum.NoWeight,
      item: { weightGrams: null },
    },
    {
      name: "NoNutrition без БЖУ",
      reason: OfferRejectionReasonEnum.NoNutrition,
      item: { nutrition: null },
    },
    {
      name: "NoNutrition при недостатке белка",
      reason: OfferRejectionReasonEnum.NoNutrition,
      item: {
        nutrition: nutrition({
          per100g: nutrients({ proteins: 3, calories: 100 }),
        }),
      },
    },
    {
      name: "InvalidNutrition",
      reason: OfferRejectionReasonEnum.InvalidNutrition,
      item: {
        nutrition: nutrition({
          per100g: nutrients({ proteins: 40, calories: 100 }),
        }),
      },
    },
    {
      name: "LowProteinPortion",
      reason: OfferRejectionReasonEnum.LowProteinPortion,
      item: {
        weightGrams: 100,
        nutrition: nutrition({
          per100g: nutrients({ proteins: 10, calories: 100 }),
        }),
      },
    },
    {
      name: "NoDelivery",
      reason: OfferRejectionReasonEnum.NoDelivery,
      place: { deliveryInfo: null },
    },
  ];

  for (const testCase of cases) {
    const place = searchPlace({
      ...testCase.place,
      items: [searchItem({ title: "Бургер", categoryNames: [], ...testCase.item })],
    });
    const result = tool.execute(
      [place],
      testCase.strategy ?? strategy,
      "бургер",
    );

    assert.deepEqual(result.offers, [], testCase.name);
    assert.equal(result.stats.considered, 0, testCase.name);
    assert.equal(result.stats.rejected.total, 1, testCase.name);
    assert.deepEqual(
      result.stats.rejected.byReason,
      { [testCase.reason]: 1 },
      testCase.name,
    );
  }
});

test("OfferSelectionTool считает воронку и инварианты статистики", () => {
  const tool = new OfferSelectionTool();
  const place = searchPlace({
    items: [
      searchItem({ title: "Бургер", categoryNames: [] }),
      searchItem({ title: "Бургер без веса", categoryNames: [], weightGrams: null }),
      searchItem({ title: "Бургер лёгкий", categoryNames: [], weightGrams: 4 }),
      searchItem({ title: "Суп", categoryNames: [] }),
    ],
  });
  const result = tool.execute(
    [place, searchPlace({ items: [] })],
    OfferSelectionStrategyEnum.ProteinValue,
    "бургер",
  );

  assert.equal(result.offers.length, 1);
  assert.equal(result.stats.places, 2);
  assert.equal(result.stats.offers, 4);
  assert.equal(result.stats.considered, 1);
  assert.equal(result.stats.rejected.total, 3);
  assert.deepEqual(result.stats.rejected.byReason, {
    [OfferRejectionReasonEnum.NoWeight]: 1,
    [OfferRejectionReasonEnum.AnomalousWeight]: 1,
    [OfferRejectionReasonEnum.NotRelevant]: 1,
  });
  assert.equal(
    result.stats.offers,
    result.stats.considered + result.stats.rejected.total,
  );
  assert.equal(
    Object.values(result.stats.rejected.byReason).reduce<number>(
      (sum, count) => sum + (count ?? 0),
      0,
    ),
    result.stats.rejected.total,
  );
});

test("OfferSelectionTool различает требования стратегий к нутриентам", () => {
  const tool = new OfferSelectionTool();
  const place = searchPlace({
    items: [searchItem({ title: "Бургер", categoryNames: [], nutrition: null })],
  });

  const bestValue = tool.execute(
    [place],
    OfferSelectionStrategyEnum.BestValue,
    "бургер",
  );
  assert.equal(bestValue.offers.length, 1);

  const proteinValue = tool.execute(
    [place],
    OfferSelectionStrategyEnum.ProteinValue,
    "бургер",
  );
  assert.equal(proteinValue.offers.length, 0);
  assert.equal(
    proteinValue.stats.rejected.byReason[OfferRejectionReasonEnum.NoNutrition],
    1,
  );
});

test("OfferSelectionTool сортирует по релевантности и базе и оставляет топ-5", () => {
  const tool = new OfferSelectionTool();
  const highRelevanceItems = [200, 300, 400, 500, 600].map((weight, index) =>
    searchItem({
      id: `high-${index}`,
      publicId: `high-${index}`,
      title: `Бургер ${index}`,
      categoryNames: [],
      weightGrams: weight,
      priceValue: 300,
    }),
  );
  const categoryOnly = searchItem({
    id: "category-only",
    publicId: "category-only",
    title: "Обед",
    categoryNames: ["Бургеры"],
    weightGrams: 1000,
    priceValue: 100,
  });
  const place = searchPlace({
    items: [...highRelevanceItems, categoryOnly],
  });

  const result = tool.execute(
    [place],
    OfferSelectionStrategyEnum.BestValue,
    "бургер",
  );

  assert.equal(result.stats.considered, 6);
  assert.equal(result.offers.length, 5);
  assert.deepEqual(
    result.offers.map((offer) => offer.metrics.weightGrams),
    [600, 500, 400, 300, 200],
  );
  assert.equal(
    result.offers.some((offer) => offer.item.id === "category-only"),
    false,
  );
});

test("OfferSelectionTool заполняет метрики и убирает items у выбранного места", () => {
  const tool = new OfferSelectionTool();
  const place = searchPlace({
    slug: "place-metrics",
    title: "Кафе метрик",
    rating: 4.7,
    ratingCount: 55,
    deliveryInfo: delivery({
      steps: [{ minOrderCost: 0, maxOrderCost: null, deliveryCost: 100 }],
      deliveryMinutes: { min: 20, max: 40 },
    }),
    items: [
      searchItem({
        title: "Бургер",
        categoryNames: [],
        priceValue: 300,
        oldPriceValue: 400,
        weightGrams: 250,
        nutrition: nutrition({
          per100g: nutrients({ proteins: 12, calories: 200 }),
        }),
      }),
    ],
  });

  const result = tool.execute(
    [place],
    OfferSelectionStrategyEnum.ProteinValue,
    "бургер",
  );
  const offer = result.offers[0];
  assert.ok(offer);

  assert.equal("items" in offer.place, false);
  assert.equal(offer.place.slug, "place-metrics");
  assert.equal(offer.place.title, "Кафе метрик");
  assert.deepEqual(offer.metrics, {
    price: 300,
    oldPrice: 400,
    discountPercent: 25,
    totalPrice: 400,
    deliveryCost: 100,
    weightGrams: 250,
    proteins100: 12,
    calories100: 200,
    proteinsPortion: 30,
    caloriesPortion: 500,
    deliveryMinutes: 30,
    rating: 4.7,
    ratingCount: 55,
  });
  assert.deepEqual(result.stats.rejected.byReason, {});
});
