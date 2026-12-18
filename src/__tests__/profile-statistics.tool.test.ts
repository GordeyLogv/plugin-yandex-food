import assert from "node:assert/strict";
import { test } from "node:test";

import type { IProfileStatisticsRow } from "../common/interfaces";
import { ProfileStatisticsTool } from "../common/tools/profile-statistics";

function row(overrides: Partial<IProfileStatisticsRow> = {}): IProfileStatisticsRow {
  return {
    status: "ordered",
    orderNumber: "order-1",
    placedAt: "2026-06-15T10:00:00Z",
    totalPrice: 100,
    currencySign: "₽",
    deliveryAddress: "ул. Тестовая, 1",
    strategy: "fast",
    placeSlug: "place-1",
    placeTitle: "Кафе",
    itemTitle: "Блюдо",
    primaryCategory: "Категория",
    weightGrams: 100,
    calories: 100,
    proteins: 10,
    fats: 5,
    carbohydrates: 10,
    isEstimated: false,
    ...overrides,
  };
}

const NOW = new Date("2026-06-15T12:00:00.000Z");

test("ProfileStatisticsTool возвращает периоды в фиксированном порядке и учитывает границы окон", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [
      row({ orderNumber: "boundary-24h", placedAt: "2026-06-14T12:00:00.000Z" }),
      row({
        orderNumber: "before-24h",
        placedAt: "2026-06-14T11:59:59.999Z",
        status: "canceled",
      }),
      row({ orderNumber: "five-days", placedAt: "2026-06-10T12:00:00.000Z" }),
      row({ orderNumber: "twenty-six-days", placedAt: "2026-05-20T12:00:00.000Z" }),
    ],
    NOW,
  );

  assert.deepEqual(
    result.periods.map((period) => period.key),
    ["24h", "72h", "7d", "30d"],
  );
  assert.deepEqual(
    result.periods.map((period) => [period.orderedCount, period.canceledCount]),
    [
      [1, 0],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  );
});

test("ProfileStatisticsTool не включает будущие заказы в завершившиеся периоды", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [row({ orderNumber: "future", placedAt: "2026-06-16T12:00:00.000Z" })],
    NOW,
  );

  assert.deepEqual(
    result.periods.map((period) => period.orderedCount),
    [0, 0, 0, 0],
  );
});

test("ProfileStatisticsTool считает cancelRate и возвращает null без заказов", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [
      row({ orderNumber: "ordered", placedAt: "2026-06-15T10:00:00Z" }),
      row({ orderNumber: "canceled-1", placedAt: "2026-06-15T10:00:00Z", status: "canceled" }),
      row({ orderNumber: "canceled-2", placedAt: "2026-06-15T10:00:00Z", status: "canceled" }),
    ],
    NOW,
  );

  const period = result.periods.find((item) => item.key === "24h");
  assert.ok(period);
  assert.equal(period.orderedCount, 1);
  assert.equal(period.canceledCount, 2);
  assert.equal(period.cancelRate, 66.7);

  const emptyResult = tool.execute(
    [row({ placedAt: "2026-01-01T00:00:00Z" })],
    NOW,
  );
  for (const emptyPeriod of emptyResult.periods) {
    assert.equal(emptyPeriod.cancelRate, null);
  }
});

test("ProfileStatisticsTool суммирует уникальные заказы и выбирает валюту с ценой", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [
      row({
        orderNumber: "multi-item",
        totalPrice: 100.2,
        currencySign: "₽",
      }),
      row({
        orderNumber: "multi-item",
        totalPrice: 999,
        currencySign: "$",
      }),
      row({
        orderNumber: "null-price",
        totalPrice: null,
        currencySign: "USD",
      }),
      row({
        orderNumber: "priced",
        totalPrice: 10,
        currencySign: "EUR",
      }),
      row({
        orderNumber: "canceled",
        status: "canceled",
        totalPrice: 500,
      }),
    ],
    NOW,
  );

  const period = result.periods.find((item) => item.key === "24h");
  assert.ok(period);
  assert.equal(period.totalSpent, 110.2);
  assert.equal(period.currencySign, "₽");

  const currencyOnlyFirst = tool.execute(
    [
      row({ orderNumber: "currency-only", totalPrice: null, currencySign: "USD" }),
      row({ orderNumber: "with-price", totalPrice: 10, currencySign: "EUR" }),
    ],
    NOW,
  ).periods[0];
  assert.ok(currencyOnlyFirst);
  assert.equal(currencyOnlyFirst.currencySign, "EUR");
});

test("ProfileStatisticsTool масштабирует нутриенты по весу и учитывает неполные строки", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [
      row({
        orderNumber: "full",
        weightGrams: 200,
        calories: 100,
        proteins: 10,
        fats: 5,
        carbohydrates: 20,
        isEstimated: false,
      }),
      row({
        orderNumber: "estimated",
        weightGrams: 50,
        calories: 50,
        proteins: null,
        fats: null,
        carbohydrates: null,
        isEstimated: true,
      }),
      row({ orderNumber: "no-weight", weightGrams: null }),
      row({ orderNumber: "no-estimate", isEstimated: null }),
      row({
        orderNumber: "no-nutrients",
        calories: null,
        proteins: null,
        fats: null,
        carbohydrates: null,
      }),
    ],
    NOW,
  );

  const period = result.periods.find((item) => item.key === "24h");
  assert.ok(period);
  assert.equal(period.calories, 225);
  assert.equal(period.proteins, 20);
  assert.equal(period.fats, 10);
  assert.equal(period.carbohydrates, 40);
  assert.equal(period.nutritionCounted, 2);
  assert.equal(period.estimatedShare, 50);

  const onlyCalories = tool.execute(
    [row({
      orderNumber: "calories-only",
      weightGrams: 100,
      calories: 123,
      proteins: null,
      fats: null,
      carbohydrates: null,
      isEstimated: false,
    })],
    NOW,
  ).periods[0];
  assert.ok(onlyCalories);
  assert.equal(onlyCalories.calories, 123);
  assert.equal(onlyCalories.proteins, null);
  assert.equal(onlyCalories.fats, null);
  assert.equal(onlyCalories.carbohydrates, null);
});

test("ProfileStatisticsTool считает любимые значения, ничьи и игнорирует отменённые", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [
      row({
        orderNumber: "one",
        strategy: "fast",
        placeSlug: "p1",
        placeTitle: "Place One",
        deliveryAddress: " ул. 1 ",
        primaryCategory: " Супы ",
        itemTitle: "Сырники",
      }),
      row({
        orderNumber: "two",
        strategy: "fast",
        placeSlug: "p1",
        placeTitle: "Place One",
        deliveryAddress: "ул. 1",
        primaryCategory: "Супы",
        itemTitle: "сырники!",
      }),
      row({
        orderNumber: "three",
        strategy: "cheap",
        placeSlug: "p2",
        placeTitle: "Place Two",
        deliveryAddress: "",
        primaryCategory: null,
        itemTitle: "Борщ",
      }),
      row({
        orderNumber: "canceled",
        status: "canceled",
        strategy: "cheap",
        placeSlug: "p2",
        placeTitle: "Place Two",
        deliveryAddress: "ул. 1",
        primaryCategory: "Супы",
        itemTitle: "Борщ",
      }),
    ],
    NOW,
  );

  const period = result.periods.find((item) => item.key === "24h");
  assert.ok(period);
  assert.deepEqual(period.favoriteStrategy, ["fast"]);
  assert.deepEqual(period.favoriteAddress, ["ул. 1"]);
  assert.deepEqual(period.favoritePlace, ["Place One"]);
  assert.deepEqual(period.favoriteItem, ["Сырники"]);
  assert.deepEqual(period.favoriteCategory, ["Супы"]);

  const tie = tool.execute(
    [
      row({ orderNumber: "a", strategy: "fast", placeSlug: "p1", placeTitle: "One" }),
      row({ orderNumber: "b", strategy: "cheap", placeSlug: "p2", placeTitle: "Two" }),
    ],
    NOW,
  ).periods[0];
  assert.ok(tie);
  assert.deepEqual(tie.favoriteStrategy, ["fast", "cheap"]);
  assert.deepEqual(tie.favoritePlace, ["One", "Two"]);
});

function localDay(offsetDays: number): string {
  return new Date(2026, 5, 15 + offsetDays, 12, 0, 0).toISOString();
}

test("ProfileStatisticsTool строит текущую и лучшую серию по локальным дням", () => {
  const tool = new ProfileStatisticsTool();
  const now = new Date(2026, 5, 15, 12, 0, 0);
  const result = tool.execute(
    [
      row({ orderNumber: "d-5", placedAt: localDay(-5) }),
      row({ orderNumber: "d-4", placedAt: localDay(-4) }),
      row({ orderNumber: "d-3", placedAt: localDay(-3) }),
      row({ orderNumber: "d-1", placedAt: localDay(-1) }),
      row({ orderNumber: "today-1", placedAt: localDay(0) }),
      row({ orderNumber: "today-2", placedAt: localDay(0) }),
      row({ orderNumber: "canceled-today", placedAt: localDay(0), status: "canceled" }),
    ],
    now,
  );

  assert.deepEqual(result.series, { current: 2, best: 3 });

  const old = tool.execute(
    [row({ orderNumber: "old", placedAt: localDay(-2) })],
    now,
  );
  assert.deepEqual(old.series, { current: 0, best: 1 });
});

test("ProfileStatisticsTool выбирает последний ordered-заказ и дедуплицирует его позиции", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [
      row({
        orderNumber: "old",
        placedAt: "2026-06-14T09:00:00Z",
        placeTitle: "Old Place",
        itemTitle: "Старое",
      }),
      row({
        orderNumber: "latest",
        placedAt: "2026-06-14T10:00:00Z",
        placeTitle: "Latest Place",
        totalPrice: 300,
        currencySign: "₽",
        itemTitle: "Суп",
      }),
      row({
        orderNumber: "latest",
        placedAt: "2026-06-14T10:00:00Z",
        placeTitle: "Latest Place",
        totalPrice: 300,
        currencySign: "₽",
        itemTitle: "Суп",
      }),
      row({
        orderNumber: "latest",
        placedAt: "2026-06-14T10:00:00Z",
        placeTitle: "Latest Place",
        totalPrice: 300,
        currencySign: "₽",
        itemTitle: "Борщ",
      }),
      row({
        orderNumber: "canceled-later",
        placedAt: "2026-06-15T11:00:00Z",
        status: "canceled",
        itemTitle: "Отменённое",
      }),
    ],
    NOW,
  );

  assert.deepEqual(result.lastOrder, {
    placedAt: "2026-06-14T10:00:00Z",
    placeTitle: "Latest Place",
    totalPrice: 300,
    currencySign: "₽",
    items: ["Суп", "Борщ"],
  });

  const canceledOnly = tool.execute(
    [row({ orderNumber: "canceled", status: "canceled" })],
    NOW,
  );
  assert.equal(canceledOnly.lastOrder, null);
});

test("ProfileStatisticsTool игнорирует строки с невалидной датой", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute(
    [row({ orderNumber: "invalid", placedAt: "not-a-date", totalPrice: 999 })],
    NOW,
  );

  for (const period of result.periods) {
    assert.equal(period.orderedCount, 0);
    assert.equal(period.totalSpent, 0);
  }
  assert.equal(result.lastOrder, null);
  assert.deepEqual(result.series, { current: 0, best: 0 });
});

test("ProfileStatisticsTool возвращает пустую статистику для пустого ввода", () => {
  const tool = new ProfileStatisticsTool();
  const result = tool.execute([], NOW);

  assert.deepEqual(
    result.periods.map((period) => period.key),
    ["24h", "72h", "7d", "30d"],
  );
  for (const period of result.periods) {
    assert.equal(period.orderedCount, 0);
    assert.equal(period.canceledCount, 0);
    assert.equal(period.cancelRate, null);
    assert.equal(period.totalSpent, 0);
    assert.equal(period.currencySign, null);
    assert.equal(period.calories, null);
    assert.equal(period.proteins, null);
    assert.equal(period.fats, null);
    assert.equal(period.carbohydrates, null);
    assert.equal(period.nutritionCounted, 0);
    assert.equal(period.estimatedShare, null);
    assert.deepEqual(period.favoriteStrategy, []);
    assert.deepEqual(period.favoriteAddress, []);
    assert.deepEqual(period.favoritePlace, []);
    assert.deepEqual(period.favoriteItem, []);
    assert.deepEqual(period.favoriteCategory, []);
  }
  assert.deepEqual(result.series, { current: 0, best: 0 });
  assert.equal(result.lastOrder, null);
});
