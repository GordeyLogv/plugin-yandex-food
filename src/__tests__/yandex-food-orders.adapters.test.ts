import assert from "node:assert/strict";
import { test } from "node:test";

import { YandexFoodOrderDetailsAdapter } from "../adapters/outbound/yandex_food/order-details";
import { YandexFoodOrdersAdapter } from "../adapters/outbound/yandex_food/orders";

import {
  createFakePage,
  createRetryToolStub,
} from "./yandex-food.fixtures.js";

const validOrdersBody = {
  pagination_settings: { cursor: "", has_more: false },
  orders: [
    {
      order_nr: "order-1",
      widgets: {
        general: {
          name: "Кафе",
          cost_value: "1 234,50",
          currency: { sign: "₽" },
        },
      },
    },
    {
      order_nr: "order-2",
      widgets: { general: { name: "Кафе 2", cost_value: 500 } },
    },
  ],
};

function orderDetailsBody(overrides: {
  orderNumber?: string;
  createdAt?: string;
  statusText?: string;
  buttons?: unknown;
  sections?: unknown;
} = {}): unknown {
  return {
    order: {
      order_nr: overrides.orderNumber ?? "order-1",
      header: { created_at: overrides.createdAt ?? "01.02.2026 в 12:30" },
      main_section: {
        payload: {
          title: overrides.statusText ?? "Доставлен",
          buttons:
            overrides.buttons ?? [
              {
                action: {
                  type: "repeat_order",
                  payload: { place: { slug: "place", name: "Кафе" } },
                },
              },
            ],
        },
      },
      sections:
        overrides.sections ?? [
          {
            type: "rows",
            payload: {
              title: "Адрес",
              rows: [{ value: " Москва, Тверская 1 " }],
            },
          },
          {
            type: "products",
            payload: {
              blocks: [
                {
                  type: "products_rows",
                  payload: {
                    rows: [
                      {
                        payload: {
                          product: { name: { value: "Бургер" } },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
    },
  };
}

test("YandexFoodOrdersAdapter маппит список заказов, курсор и параметры запроса", async () => {
  const fake = createFakePage(() => ({ status: 200, body: validOrdersBody }));
  const adapter = new YandexFoodOrdersAdapter(createRetryToolStub());

  const page = await adapter.execute(fake.page, "cursor-1");

  const options = fake.calls[0].options as {
    timeout: number;
    data: { goods_items_limit: number; cursor?: string };
  };
  assert.equal(options.timeout, 60_000);
  assert.deepEqual(options.data, {
    goods_items_limit: 6,
    cursor: "cursor-1",
  });
  assert.deepEqual(page, {
    orders: [
      {
        orderNumber: "order-1",
        placeName: "Кафе",
        totalPrice: 1234.5,
        currencySign: "₽",
      },
      {
        orderNumber: "order-2",
        placeName: "Кафе 2",
        totalPrice: 500,
        currencySign: null,
      },
    ],
    cursor: null,
    hasMore: false,
  });

  const paginatedFake = createFakePage(() => ({
    status: 200,
    body: {
      pagination_settings: { cursor: "next", has_more: true },
      orders: [],
    },
  }));
  const paginated = await adapter.execute(paginatedFake.page);
  assert.deepEqual(paginated, {
    orders: [],
    cursor: "next",
    hasMore: true,
  });
  assert.deepEqual(
    (paginatedFake.calls[0].options as { data: unknown }).data,
    { goods_items_limit: 6 },
  );
});

test("YandexFoodOrdersAdapter отклоняет невалидный ответ и элементы", async () => {
  const adapter = new YandexFoodOrdersAdapter(createRetryToolStub());

  const invalidList = createFakePage(() => ({ status: 200, body: { orders: {} } }));
  await assert.rejects(
    () => adapter.execute(invalidList.page),
    { message: "Ответ истории заказов не содержит списка заказов" },
  );

  const invalidItem = createFakePage(() => ({
    status: 200,
    body: { orders: [null] },
  }));
  await assert.rejects(
    () => adapter.execute(invalidItem.page),
    { message: "Элемент истории заказов имеет неверный формат" },
  );

  const missingFields = createFakePage(() => ({
    status: 200,
    body: { orders: [{ order_nr: "order-1" }] },
  }));
  await assert.rejects(
    () => adapter.execute(missingFields.page),
    { message: "Элемент истории заказов не содержит обязательных полей" },
  );
});

test("YandexFoodOrdersAdapter ретраит 500 и сетевые ошибки, но не 400", async () => {
  const adapter = new YandexFoodOrdersAdapter(createRetryToolStub());
  let calls = 0;
  const retryableFake = createFakePage(() => {
    calls += 1;
    return calls === 1
      ? { status: 500 }
      : { status: 200, body: validOrdersBody };
  });
  const page = await adapter.execute(retryableFake.page);
  assert.equal(retryableFake.calls.length, 2);
  assert.equal(page.orders.length, 2);

  const badRequestFake = createFakePage(() => ({ status: 400 }));
  await assert.rejects(
    () => adapter.execute(badRequestFake.page),
    /История заказов Яндекс Еды вернула HTTP 400/,
  );
  assert.equal(badRequestFake.calls.length, 1);

  const networkError = new Error("network failed");
  const networkFake = createFakePage(() => {
    throw networkError;
  });
  await assert.rejects(
    () => adapter.execute(networkFake.page),
    (error: unknown) => error === networkError,
  );
  assert.equal(networkFake.calls.length, 3);
});

test("YandexFoodOrderDetailsAdapter запрашивает и маппит карточку заказа", async () => {
  const fake = createFakePage(() => ({
    status: 200,
    body: orderDetailsBody(),
  }));
  const adapter = new YandexFoodOrderDetailsAdapter(createRetryToolStub());

  const details = await adapter.execute(fake.page, "order-1");

  const options = fake.calls[0].options as {
    timeout: number;
    data: { order_nr: string };
  };
  assert.equal(options.timeout, 60_000);
  assert.deepEqual(options.data, { order_nr: "order-1" });
  assert.deepEqual(details, {
    orderNumber: "order-1",
    placeName: "Кафе",
    placeSlug: "place",
    statusText: "Доставлен",
    placedAt: new Date(2026, 1, 1, 12, 30).toISOString(),
    deliveryAddress: "Москва, Тверская 1",
    items: [{ title: "Бургер" }],
  });
});

test("YandexFoodOrderDetailsAdapter проверяет обязательные поля, номер и дату", async () => {
  const adapter = new YandexFoodOrderDetailsAdapter(createRetryToolStub());

  const missingFields = createFakePage(() => ({
    status: 200,
    body: { order: { order_nr: "order-1" } },
  }));
  await assert.rejects(
    () => adapter.execute(missingFields.page, "order-1"),
    { message: "Карточка заказа не содержит обязательных полей" },
  );

  const mismatched = createFakePage(() => ({
    status: 200,
    body: orderDetailsBody({ orderNumber: "order-2" }),
  }));
  await assert.rejects(
    () => adapter.execute(mismatched.page, "order-1"),
    { message: "Карточка заказа содержит номер, отличный от запрошенного" },
  );

  const invalidDate = createFakePage(() => ({
    status: 200,
    body: orderDetailsBody({ createdAt: "not-a-date" }),
  }));
  const details = await adapter.execute(invalidDate.page, "order-1");
  assert.equal(details.placedAt, null);

  const invalidRow = createFakePage(() => ({
    status: 200,
    body: orderDetailsBody({
      sections: [
        {
          type: "products",
          payload: {
            blocks: [{ type: "products_rows", payload: { rows: [null] } }],
          },
        },
      ],
    }),
  }));
  await assert.rejects(
    () => adapter.execute(invalidRow.page, "order-1"),
    { message: "Строка состава заказа имеет неверный формат" },
  );

  const missingTitle = createFakePage(() => ({
    status: 200,
    body: orderDetailsBody({
      sections: [
        {
          type: "products",
          payload: {
            blocks: [
              {
                type: "products_rows",
                payload: { rows: [{ payload: { product: { name: {} } } }] },
              },
            ],
          },
        },
      ],
    }),
  }));
  await assert.rejects(
    () => adapter.execute(missingTitle.page, "order-1"),
    { message: "Позиция заказа не содержит названия блюда" },
  );
});

test("YandexFoodOrderDetailsAdapter ретраит 500 и сетевые ошибки, но не 400", async () => {
  const adapter = new YandexFoodOrderDetailsAdapter(createRetryToolStub());
  let calls = 0;
  const retryableFake = createFakePage(() => {
    calls += 1;
    return calls === 1
      ? { status: 500 }
      : { status: 200, body: orderDetailsBody() };
  });
  const details = await adapter.execute(retryableFake.page, "order-1");
  assert.equal(retryableFake.calls.length, 2);
  assert.equal(details.orderNumber, "order-1");

  const badRequestFake = createFakePage(() => ({ status: 400 }));
  await assert.rejects(
    () => adapter.execute(badRequestFake.page, "order-1"),
    /Карточка заказа Яндекс Еды вернула HTTP 400/,
  );
  assert.equal(badRequestFake.calls.length, 1);

  const networkError = new Error("network failed");
  const networkFake = createFakePage(() => {
    throw networkError;
  });
  await assert.rejects(
    () => adapter.execute(networkFake.page, "order-1"),
    (error: unknown) => error === networkError,
  );
  assert.equal(networkFake.calls.length, 3);
});
