import assert from "node:assert/strict";
import { test } from "node:test";

import { SearchCompactResultMapper } from "../common/mappers/search-compact-result";

import type {
  IOfferSelectionResult,
  IOfferSelectionStats,
  ISelectedOffer,
  ISearchCompactResultInput,
} from "../common/interfaces";

import {
  OfferRejectionReasonEnum,
  OfferSelectionStrategyEnum,
} from "../common/enums";

interface ISelectedOfferOverrides {
  place?: Partial<ISelectedOffer["place"]>;
  item?: Partial<ISelectedOffer["item"]>;
  metrics?: Partial<ISelectedOffer["metrics"]>;
  score?: Partial<ISelectedOffer["score"]>;
}

function selectedOffer(
  overrides: ISelectedOfferOverrides = {},
): ISelectedOffer {
  const base: ISelectedOffer = {
    place: {
      slug: "place-1",
      brandSlug: null,
      title: "Кафе",
      business: "ООО Кафе",
      available: true,
      availableTo: null,
      url: "https://eda.yandex/place-1",
      delivery: "fast",
      priceCategory: null,
      tags: [],
      lowerMeta: [],
      pictureUrl: null,
      rating: 4.5,
      ratingCount: 100,
      deliveryInfo: {
        minimalOrderCost: null,
        freeDeliveryFrom: null,
        steps: [],
        smallOrderFee: null,
        serviceFee: "20 ₽",
        deliveryMinutes: { min: 30, max: 60 },
        conditionsText: null,
        promos: [],
      },
    },
    item: {
      id: "item-1",
      publicId: "pub-1",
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
      nutrition: {
        per100g: {
          calories: 250,
          proteins: 10,
          fats: 12,
          carbohydrates: 25,
        },
        isEstimated: true,
        sourceDescription: "оценка",
      },
      menuItemId: 42,
    },
    metrics: {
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
    },
    score: { base: 1 },
  };

  return {
    place: { ...base.place, ...overrides.place },
    item: { ...base.item, ...overrides.item },
    metrics: { ...base.metrics, ...overrides.metrics },
    score: { ...base.score, ...overrides.score },
  };
}

function stats(
  overrides: Partial<IOfferSelectionStats> = {},
): IOfferSelectionStats {
  return {
    places: 3,
    offers: 12,
    considered: 7,
    rejected: {
      total: 5,
      byReason: {
        [OfferRejectionReasonEnum.NoPrice]: 3,
        [OfferRejectionReasonEnum.SemiFinished]: 2,
        [OfferRejectionReasonEnum.Unavailable]: 1,
        [OfferRejectionReasonEnum.NotRelevant]: 0,
      },
    },
    ...overrides,
  };
}

function input(
  selectionResult: IOfferSelectionResult,
  overrides: Partial<ISearchCompactResultInput> = {},
): ISearchCompactResultInput {
  return {
    query: "бургер",
    address: "Москва, Тверская, 1",
    strategy: OfferSelectionStrategyEnum.BestValue,
    userQuery: "бургер",
    selectionResult,
    ...overrides,
  };
}

test("SearchCompactResultMapper собирает summary, reasons и offers без message при непустом результате", () => {
  const mapper = new SearchCompactResultMapper();
  const offers = [
    selectedOffer({
      place: { delivery: null },
      item: { title: "Бургер 1" },
    }),
    selectedOffer({
      place: { delivery: "fast" },
      item: { title: "Бургер 2" },
    }),
  ];

  const result = mapper.map(input({ offers, stats: stats() }));

  assert.equal(result.query, "бургер");
  assert.equal(result.address, "Москва, Тверская, 1");
  assert.equal(result.strategy, OfferSelectionStrategyEnum.BestValue);
  assert.equal("message" in result, false);
  assert.deepEqual(result.summary, {
    found: 12,
    places: 3,
    rejected: 5,
    reasons: [
      {
        reason: OfferRejectionReasonEnum.NoPrice,
        label: "нет цены",
        count: 3,
      },
      {
        reason: OfferRejectionReasonEnum.SemiFinished,
        label: "полуфабрикат",
        count: 2,
      },
      {
        reason: OfferRejectionReasonEnum.Unavailable,
        label: "недоступно",
        count: 1,
      },
    ],
    considered: 7,
    topCount: 2,
  });
  assert.equal(result.summary.found, result.summary.considered + result.summary.rejected);
  assert.equal(result.summary.topCount, result.offers.length);
  assert.equal(result.offers.length, 2);
  assert.deepEqual(result.offers[0].place, {
    title: "Кафе",
    business: "ООО Кафе",
    url: "https://eda.yandex/place-1",
    rating: 4.5,
    ratingCount: 100,
    delivery: "30–60 мин",
    serviceFee: "20 ₽",
  });
  assert.deepEqual(result.offers[0].item, {
    title: "Бургер 1",
    weightGrams: 200,
    categoryNames: ["Бургеры"],
    nutrition: {
      per100g: {
        calories: 250,
        proteins: 10,
        fats: 12,
        carbohydrates: 25,
      },
      isEstimated: true,
    },
  });
  assert.deepEqual(result.offers[0].metrics, {
    totalPrice: 400,
    deliveryNote: "с доставкой",
    valueLabel: "50 г/100 ₽",
  });
  assert.equal(result.offers[1].place.delivery, "fast");
});

test("SearchCompactResultMapper добавляет message с топ-3 причинами только при пустом offers", () => {
  const mapper = new SearchCompactResultMapper();
  const result = mapper.map(
    input({
      offers: [],
      stats: stats({
        offers: 14,
        considered: 4,
        rejected: {
          total: 10,
          byReason: {
            [OfferRejectionReasonEnum.NoPrice]: 4,
            [OfferRejectionReasonEnum.SemiFinished]: 3,
            [OfferRejectionReasonEnum.Unavailable]: 2,
            [OfferRejectionReasonEnum.NotRelevant]: 1,
          },
        },
      }),
    }),
  );

  assert.equal(result.summary.topCount, 0);
  assert.equal(result.summary.found, 14);
  assert.equal(result.summary.found, result.summary.considered + result.summary.rejected);
  assert.equal(result.summary.rejected, 10);
  assert.ok(typeof result.message === "string");
  assert.match(result.message, /По запросу «бургер» не найдено подходящего блюда/);
  assert.match(result.message, /no-price \(4\), semi-finished \(3\), unavailable \(2\)/);
  assert.equal(result.offers.length, 0);
});

test("SearchCompactResultMapper формирует valueLabel для всех стратегий и защищает деление", () => {
  const mapper = new SearchCompactResultMapper();
  const offer = selectedOffer();

  const bestValue = mapper.map(
    input(
      { offers: [offer], stats: stats({ offers: 1, rejected: { total: 0, byReason: {} } }) },
      { strategy: OfferSelectionStrategyEnum.BestValue },
    ),
  );
  assert.equal(bestValue.offers[0].metrics.valueLabel, "50 г/100 ₽");

  const proteinLight = mapper.map(
    input(
      { offers: [offer], stats: stats({ offers: 1, rejected: { total: 0, byReason: {} } }) },
      { strategy: OfferSelectionStrategyEnum.ProteinLight },
    ),
  );
  assert.equal(proteinLight.offers[0].metrics.valueLabel, "10 г белка/100 ккал");

  const proteinValue = mapper.map(
    input(
      { offers: [offer], stats: stats({ offers: 1, rejected: { total: 0, byReason: {} } }) },
      { strategy: OfferSelectionStrategyEnum.ProteinValue },
    ),
  );
  assert.equal(proteinValue.offers[0].metrics.valueLabel, "5 г белка/100 ₽");

  const zeroCalories = selectedOffer({
    metrics: { calories100: 0, weightGrams: null, proteinsPortion: null },
  });
  const proteinLightZero = mapper.map(
    input(
      {
        offers: [zeroCalories],
        stats: stats({ offers: 1, rejected: { total: 0, byReason: {} } }),
      },
      { strategy: OfferSelectionStrategyEnum.ProteinLight },
    ),
  );
  assert.equal(proteinLightZero.offers[0].metrics.valueLabel, null);

  const noValue = mapper.map(
    input(
      {
        offers: [zeroCalories],
        stats: stats({ offers: 1, rejected: { total: 0, byReason: {} } }),
      },
      { strategy: OfferSelectionStrategyEnum.BestValue },
    ),
  );
  assert.equal(noValue.offers[0].metrics.valueLabel, null);

  const noProteinPortion = mapper.map(
    input(
      {
        offers: [zeroCalories],
        stats: stats({ offers: 1, rejected: { total: 0, byReason: {} } }),
      },
      { strategy: OfferSelectionStrategyEnum.ProteinValue },
    ),
  );
  assert.equal(noProteinPortion.offers[0].metrics.valueLabel, null);
});

test("SearchCompactResultMapper различает сбор и бесплатную доставку и сохраняет nutrition null", () => {
  const mapper = new SearchCompactResultMapper();
  const withFee = selectedOffer({
    item: { nutrition: null },
    metrics: { price: 250, deliveryCost: 100, totalPrice: 400 },
  });
  const freeDelivery = selectedOffer({
    metrics: { price: 300, deliveryCost: 0, totalPrice: 300 },
  });

  const result = mapper.map(
    input({
      offers: [withFee, freeDelivery],
      stats: stats({ offers: 2, rejected: { total: 0, byReason: {} } }),
    }),
  );

  assert.equal(result.offers[0].item.nutrition, null);
  assert.equal(result.offers[0].metrics.deliveryNote, "с доставкой и сбором");
  assert.equal(result.offers[1].metrics.deliveryNote, "с бесплатной доставкой");
});
