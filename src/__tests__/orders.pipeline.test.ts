import assert from "node:assert/strict";
import { test } from "node:test";

import { OrdersPipeline } from "../adapters/outbound/pipelines";

import type {
  IYandexFoodOrderDetails,
  IYandexFoodOrderDetailsAdapter,
  IYandexFoodOrderListItem,
  IYandexFoodOrdersAdapter,
  IYandexFoodOrdersPage,
} from "../common/interfaces";

import { createPipelineBrowserHarness, unexpected } from "./pipeline.fixtures.js";

function listItem(
  overrides: Partial<IYandexFoodOrderListItem> = {},
): IYandexFoodOrderListItem {
  return {
    orderNumber: "order-1",
    placeName: "Кафе из списка",
    totalPrice: 700,
    currencySign: "₽",
    ...overrides,
  };
}

function orderDetails(
  overrides: Partial<IYandexFoodOrderDetails> = {},
): IYandexFoodOrderDetails {
  return {
    orderNumber: "order-1",
    placeName: "Кафе из деталей",
    placeSlug: "cafe",
    statusText: "Завершён",
    placedAt: "2026-01-01T10:00:00.000Z",
    deliveryAddress: "Москва",
    items: [{ title: "Пицца" }],
    ...overrides,
  };
}

function ordersPage(
  overrides: Partial<IYandexFoodOrdersPage> = {},
): IYandexFoodOrdersPage {
  return {
    orders: [],
    cursor: null,
    hasMore: false,
    ...overrides,
  };
}

function ordersAdapter(
  execute: IYandexFoodOrdersAdapter["execute"],
): IYandexFoodOrdersAdapter {
  return { execute };
}

function detailsAdapter(
  execute: IYandexFoodOrderDetailsAdapter["execute"],
): IYandexFoodOrderDetailsAdapter {
  return { execute };
}

test("OrdersPipeline получает детали и объединяет их с элементами списка", async () => {
  const harness = createPipelineBrowserHarness();
  const first = listItem({
    orderNumber: "order-1",
    placeName: "Список 1",
    totalPrice: 700,
    currencySign: "₽",
  });
  const second = listItem({
    orderNumber: "order-2",
    placeName: "Список 2",
    totalPrice: 900,
    currencySign: "$",
  });
  const firstDetails = orderDetails({
    orderNumber: "order-1",
    placeName: "Детали 1",
  });
  const secondDetails = orderDetails({
    orderNumber: "order-2",
    placeName: null,
    statusText: "Доставлен",
  });

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async (page, cursor) => {
      harness.calls.push("orders");
      assert.equal(page, harness.authorizedPage);
      assert.equal(cursor, undefined);
      return ordersPage({ orders: [first, second] });
    }),
    detailsAdapter(async (page, orderNumber) => {
      harness.calls.push(`details:${orderNumber}`);
      assert.equal(page, harness.authorizedPage);
      return orderNumber === "order-1" ? firstDetails : secondDetails;
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies);

  assert.deepEqual(result, [
    {
      ...firstDetails,
      placeName: "Детали 1",
      totalPrice: 700,
      currencySign: "₽",
    },
    {
      ...secondDetails,
      placeName: "Список 2",
      totalPrice: 900,
      currencySign: "$",
    },
  ]);
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "orders",
    "details:order-1",
    "details:order-2",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline проходит все страницы и запрашивает детали только после списка", async () => {
  const harness = createPipelineBrowserHarness();
  const first = listItem({ orderNumber: "order-1" });
  const second = listItem({ orderNumber: "order-2" });
  const receivedCursors: Array<string | undefined> = [];

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async (page, cursor) => {
      harness.calls.push(`orders:${cursor ?? "none"}`);
      assert.equal(page, harness.authorizedPage);
      receivedCursors.push(cursor);
      return cursor === undefined
        ? ordersPage({
            orders: [first],
            cursor: "next",
            hasMore: true,
          })
        : ordersPage({ orders: [second], cursor: "ignored", hasMore: false });
    }),
    detailsAdapter(async (page, orderNumber) => {
      harness.calls.push(`details:${orderNumber}`);
      assert.equal(page, harness.authorizedPage);
      return orderDetails({ orderNumber });
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies);

  assert.deepEqual(receivedCursors, [undefined, "next"]);
  assert.deepEqual(
    result.map((order) => order.orderNumber),
    ["order-1", "order-2"],
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "orders:none",
    "orders:next",
    "details:order-1",
    "details:order-2",
    "close",
  ]);
});

test("OrdersPipeline отклоняет hasMore без курсора", async () => {
  const harness = createPipelineBrowserHarness();

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async () => {
      harness.calls.push("orders");
      return ordersPage({
        orders: [listItem()],
        cursor: null,
        hasMore: true,
      });
    }),
    detailsAdapter(async () => unexpected("details")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    { message: "История заказов вернула некорректный курсор" },
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "orders", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline отклоняет повторно встреченный курсор без бесконечного цикла", async () => {
  const harness = createPipelineBrowserHarness();
  let pageNumber = 0;

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async () => {
      pageNumber += 1;
      harness.calls.push(`orders:${pageNumber}`);
      return ordersPage({
        orders: [listItem({ orderNumber: `order-${pageNumber}` })],
        cursor: "same",
        hasMore: true,
      });
    }),
    detailsAdapter(async () => unexpected("details")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    { message: "История заказов вернула некорректный курсор" },
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "orders:1",
    "orders:2",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline закрывает браузер и пробрасывает ошибку списка на следующей странице", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("orders failed");
  let pageNumber = 0;

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async () => {
      pageNumber += 1;
      harness.calls.push(`orders:${pageNumber}`);
      if (pageNumber === 2) {
        throw error;
      }
      return ordersPage({
        orders: [listItem()],
        cursor: "next",
        hasMore: true,
      });
    }),
    detailsAdapter(async () => unexpected("details")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "orders:1",
    "orders:2",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline не возвращает частичный результат при ошибке деталей", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("details failed");

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async (page) => {
      harness.calls.push("orders");
      assert.equal(page, harness.authorizedPage);
      return ordersPage({
        orders: [
          listItem({ orderNumber: "order-1" }),
          listItem({ orderNumber: "order-2" }),
        ],
      });
    }),
    detailsAdapter(async (page, orderNumber) => {
      harness.calls.push(`details:${orderNumber}`);
      if (orderNumber === "order-2") {
        throw error;
      }
      return orderDetails({ orderNumber });
    }),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "orders",
    "details:order-1",
    "details:order-2",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline возвращает пустой список заказов и закрывает браузер", async () => {
  const harness = createPipelineBrowserHarness();

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    ordersAdapter(async (page) => {
      harness.calls.push("orders");
      assert.equal(page, harness.authorizedPage);
      return ordersPage();
    }),
    detailsAdapter(async () => unexpected("details")),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies);

  assert.deepEqual(result, []);
  assert.deepEqual(harness.calls, ["browser", "cookies", "orders", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline закрывает браузер и пробрасывает ошибку установки кук", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("cookies failed");

  const pipeline = new OrdersPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter({
      execute: async () => {
        harness.calls.push("cookies");
        throw error;
      },
    }),
    ordersAdapter(async () => unexpected("orders")),
    detailsAdapter(async () => unexpected("details")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("OrdersPipeline не закрывает браузер, если он не был создан", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("browser failed");

  const pipeline = new OrdersPipeline(
    harness.browserAdapter({
      execute: async () => {
        harness.calls.push("browser");
        throw error;
      },
    }),
    harness.cookiesAdapter(),
    ordersAdapter(async () => unexpected("orders")),
    detailsAdapter(async () => unexpected("details")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser"]);
  assert.deepEqual(harness.closedBrowsers, []);
});
