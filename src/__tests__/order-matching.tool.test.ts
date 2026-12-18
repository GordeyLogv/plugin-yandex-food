import assert from "node:assert/strict";
import { test } from "node:test";

import type { ISearchInCartOffer, IYandexFoodOrder } from "../common/interfaces";
import { OrderMatchingTool } from "../common/tools/order-matching";

function candidate(overrides: Partial<ISearchInCartOffer> = {}): ISearchInCartOffer {
  return {
    searchId: 1,
    position: 1,
    placeSlug: "place",
    placeTitle: "Кафе",
    itemTitle: "Бургер",
    addedAt: "2026-01-01T10:00:00Z",
    ...overrides,
  };
}

function order(overrides: Partial<IYandexFoodOrder> = {}): IYandexFoodOrder {
  return {
    orderNumber: "order-1",
    placeName: "Кафе",
    placeSlug: "place",
    statusText: "Доставлен",
    placedAt: "2026-01-01T11:00:00Z",
    deliveryAddress: "ул. Тестовая, 1",
    totalPrice: 500,
    currencySign: "₽",
    items: [{ title: "Бургер" }],
    ...overrides,
  };
}

test("OrderMatchingTool сопоставляет по slug и переносит поля заказа", () => {
  const tool = new OrderMatchingTool();
  const match = tool.execute(
    [candidate({ searchId: 7, position: 2 })],
    [order({ placeName: "Другое название", statusText: "Завершён" })],
  );

  assert.deepEqual(match, [
    {
      searchId: 7,
      position: 2,
      status: "ordered",
      order: {
        orderNumber: "order-1",
        placedAt: "2026-01-01T11:00:00Z",
        totalPrice: 500,
        currencySign: "₽",
        deliveryAddress: "ул. Тестовая, 1",
        placeSlug: "place",
        placeTitle: "Другое название",
      },
    },
  ]);
});

test("OrderMatchingTool использует нормализованные названия при placeSlug: null", () => {
  const tool = new OrderMatchingTool();

  const match = tool.execute(
    [candidate({ placeSlug: "other", placeTitle: "Кафе Ёлка!", itemTitle: "Сырники" })],
    [order({
      placeSlug: null,
      placeName: "кафе елка",
      items: [{ title: "сырники!" }],
    })],
  );

  assert.equal(match.length, 1);
  assert.equal(match[0]?.order.placeTitle, "кафе елка");

  const noPlace = tool.execute(
    [candidate({ placeTitle: "!!!" })],
    [order({ placeSlug: null, placeName: "Кафе" })],
  );
  assert.deepEqual(noPlace, []);

  const noItem = tool.execute(
    [candidate({ itemTitle: "!!!" })],
    [order()],
  );
  assert.deepEqual(noItem, []);
});

test("OrderMatchingTool учитывает только заказы с валидной датой не раньше addedAt", () => {
  const tool = new OrderMatchingTool();

  const match = tool.execute(
    [candidate({ addedAt: "2026-01-01T10:00:00Z" })],
    [
      order({ orderNumber: "null-date", placedAt: null }),
      order({ orderNumber: "bad-date", placedAt: "not-a-date" }),
      order({ orderNumber: "before", placedAt: "2026-01-01T09:59:59Z" }),
      order({ orderNumber: "equal", placedAt: "2026-01-01T10:00:00Z" }),
    ],
  );

  assert.equal(match.length, 1);
  assert.equal(match[0]?.order.orderNumber, "equal");
});

test("OrderMatchingTool отдаёт приоритет ordered над canceled", () => {
  const tool = new OrderMatchingTool();

  const matches = tool.execute(
    [candidate()],
    [
      order({ orderNumber: "canceled-first", statusText: "Отменён" }),
      order({ orderNumber: "ordered", statusText: "Доставлен" }),
      order({ orderNumber: "unknown", statusText: "В пути" }),
    ],
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.status, "ordered");
  assert.equal(matches[0]?.order.orderNumber, "ordered");
});

test("OrderMatchingTool возвращает canceled, если подходящего ordered нет", () => {
  const tool = new OrderMatchingTool();

  const matches = tool.execute(
    [candidate()],
    [
      order({ orderNumber: "unknown", statusText: "В пути" }),
      order({ orderNumber: "canceled", statusText: "Отменён" }),
    ],
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.status, "canceled");
  assert.equal(matches[0]?.order.orderNumber, "canceled");
});

test("OrderMatchingTool игнорирует кандидата с невалидной датой", () => {
  const tool = new OrderMatchingTool();

  assert.deepEqual(
    tool.execute([candidate({ addedAt: "not-a-date" })], [order()]),
    [],
  );
});

test("OrderMatchingTool сохраняет порядок кандидатов и пропускает несопоставленных", () => {
  const tool = new OrderMatchingTool();

  const matches = tool.execute(
    [
      candidate({ searchId: 10, position: 1 }),
      candidate({ searchId: 20, position: 2, placeSlug: "other", itemTitle: "Суп" }),
      candidate({ searchId: 30, position: 3, placeSlug: "third" }),
    ],
    [
      order({ orderNumber: "first", placeSlug: "place" }),
      order({ orderNumber: "third", placeSlug: "third" }),
    ],
  );

  assert.deepEqual(
    matches.map((match) => [match.searchId, match.position, match.order.orderNumber]),
    [
      [10, 1, "first"],
      [30, 3, "third"],
    ],
  );
});

test("OrderMatchingTool выбирает первый ordered, последний canceled и не матчит по имени при заданном slug", () => {
  const tool = new OrderMatchingTool();

  const multipleOrdered = tool.execute(
    [candidate()],
    [
      order({ orderNumber: "ordered-1", statusText: "Доставлен" }),
      order({ orderNumber: "ordered-2", statusText: "Получен" }),
    ],
  );
  assert.equal(multipleOrdered[0]?.order.orderNumber, "ordered-1");

  const multipleCanceled = tool.execute(
    [candidate()],
    [
      order({ orderNumber: "canceled-1", statusText: "Отменён" }),
      order({ orderNumber: "canceled-2", statusText: "Отменён" }),
    ],
  );
  assert.equal(multipleCanceled[0]?.order.orderNumber, "canceled-2");
  assert.equal(multipleCanceled[0]?.status, "canceled");

  const bothStatuses = tool.execute(
    [candidate()],
    [order({ statusText: "Завершён и отменён" })],
  );
  assert.equal(bothStatuses[0]?.status, "ordered");

  const otherSlug = tool.execute(
    [candidate()],
    [
      order({
        placeSlug: "other",
        placeName: "Кафе",
        statusText: "Доставлен",
      }),
    ],
  );
  assert.deepEqual(otherSlug, []);
  assert.deepEqual(tool.execute([candidate()], []), []);
});
