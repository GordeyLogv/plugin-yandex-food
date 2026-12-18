import assert from "node:assert/strict";
import { test } from "node:test";

import { ProfileService } from "../adapters/inbound/services/profile";

import type {
  IAuthService,
  IOrderMatch,
  IOrderMatchingTool,
  IOrdersPipeline,
  IProfileResult,
  IProfileStatisticsRow,
  IProfileStatisticsTool,
  ISearchInCartOffer,
  ISearchResultRepository,
  IYandexFoodAuthState,
  IYandexFoodOrder,
} from "../common/interfaces";

import { SessionProvider } from "../common/enums";

function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

function authState(): IYandexFoodAuthState {
  return {
    cookies: [],
    origins: [{ origin: "https://saved.example", localStorage: [] }],
  };
}

function candidate(
  overrides: Partial<ISearchInCartOffer> = {},
): ISearchInCartOffer {
  return {
    searchId: 7,
    position: 2,
    placeSlug: "place-1",
    placeTitle: "Кафе",
    itemTitle: "Бургер",
    addedAt: "2026-01-01T10:00:00.000Z",
    ...overrides,
  };
}

function order(
  overrides: Partial<IYandexFoodOrder> = {},
): IYandexFoodOrder {
  return {
    orderNumber: "order-1",
    placeName: "Кафе",
    placeSlug: "place-1",
    statusText: "Доставлен",
    placedAt: "2026-01-01T11:00:00.000Z",
    deliveryAddress: "ул. Тестовая, 1",
    totalPrice: 500,
    currencySign: "₽",
    items: [{ title: "Бургер" }],
    ...overrides,
  };
}

function orderMatch(): IOrderMatch {
  return {
    searchId: 7,
    position: 2,
    status: "ordered",
    order: {
      orderNumber: "order-1",
      placedAt: "2026-01-01T11:00:00.000Z",
      totalPrice: 500,
      currencySign: "₽",
      deliveryAddress: "ул. Тестовая, 1",
      placeSlug: "place-1",
      placeTitle: "Кафе",
    },
  };
}

function statisticsRow(
  overrides: Partial<IProfileStatisticsRow> = {},
): IProfileStatisticsRow {
  return {
    status: "ordered",
    orderNumber: "order-1",
    placedAt: "2026-01-01T11:00:00.000Z",
    totalPrice: 500,
    currencySign: "₽",
    deliveryAddress: "ул. Тестовая, 1",
    strategy: "best-value",
    placeSlug: "place-1",
    placeTitle: "Кафе",
    itemTitle: "Бургер",
    primaryCategory: "Бургеры",
    weightGrams: 200,
    calories: 500,
    proteins: 25,
    fats: 20,
    carbohydrates: 40,
    isEstimated: false,
    ...overrides,
  };
}

function profileResult(): IProfileResult {
  return {
    periods: [],
    series: { current: 0, best: 0 },
    lastOrder: null,
  };
}

function createSearchResultRepository(
  handlers: Partial<ISearchResultRepository>,
): ISearchResultRepository {
  return {
    create:
      handlers.create ?? (async () => unexpected("create")),
    updateStatus:
      handlers.updateStatus ?? (async () => unexpected("updateStatus")),
    selectOffer:
      handlers.selectOffer ?? (async () => unexpected("selectOffer")),
    getOfferForCart:
      handlers.getOfferForCart ??
      (async () => unexpected("getOfferForCart")),
    getInCartOffers:
      handlers.getInCartOffers ??
      (async () => unexpected("getInCartOffers")),
    saveOrderMatches:
      handlers.saveOrderMatches ??
      (async () => unexpected("saveOrderMatches")),
    getProfileStatisticsData:
      handlers.getProfileStatisticsData ??
      (async () => unexpected("getProfileStatisticsData")),
  };
}

function unusedAuthService(): IAuthService {
  return {
    ensureAuthenticated: async () => unexpected("authService"),
  };
}

function unusedOrdersPipeline(): IOrdersPipeline {
  return {
    execute: async () => unexpected("ordersPipeline"),
  };
}

function unusedOrderMatchingTool(): IOrderMatchingTool {
  return {
    execute: () => unexpected("orderMatchingTool"),
  };
}

function unusedProfileStatisticsTool(): IProfileStatisticsTool {
  return {
    execute: () => unexpected("profileStatisticsTool"),
  };
}

test("ProfileService при отсутствии кандидатов сразу возвращает статистику без авторизации и заказов", async () => {
  const calls: string[] = [];
  const rows = [statisticsRow()];
  const result = profileResult();
  const captured: {
    rows: IProfileStatisticsRow[] | null;
    now: Date | null;
  } = { rows: null, now: null };

  const repository = createSearchResultRepository({
    getInCartOffers: async () => {
      calls.push("getInCartOffers");
      return [];
    },
    getProfileStatisticsData: async () => {
      calls.push("getProfileStatisticsData");
      return rows;
    },
  });

  const statisticsTool: IProfileStatisticsTool = {
    execute: (receivedRows, now) => {
      calls.push("statistics");
      captured.rows = receivedRows;
      captured.now = now;
      return result;
    },
  };

  const service = new ProfileService(
    unusedAuthService(),
    repository,
    unusedOrdersPipeline(),
    unusedOrderMatchingTool(),
    statisticsTool,
  );

  const before = Date.now();
  const actual = await service.execute();
  const after = Date.now();

  assert.equal(actual, result);
  assert.equal(captured.rows, rows);
  assert.ok(captured.now instanceof Date);
  assert.ok(captured.now.getTime() >= before);
  assert.ok(captured.now.getTime() <= after);
  assert.deepEqual(calls, [
    "getInCartOffers",
    "getProfileStatisticsData",
    "statistics",
  ]);
});

test("ProfileService сопоставляет кандидатов с заказами и сохраняет совпадения", async () => {
  const calls: string[] = [];
  const candidates = [candidate()];
  const orders = [order()];
  const matches = [orderMatch()];
  const rows = [statisticsRow()];
  const result = profileResult();
  const state = authState();
  let matchedCandidates: ISearchInCartOffer[] | null = null;
  let matchedOrders: IYandexFoodOrder[] | null = null;
  let savedMatches: IOrderMatch[] | null = null;

  const authService: IAuthService = {
    ensureAuthenticated: async (provider) => {
      calls.push("auth");
      assert.equal(provider, SessionProvider.YandexFood);
      return state;
    },
  };

  const repository = createSearchResultRepository({
    getInCartOffers: async () => {
      calls.push("getInCartOffers");
      return candidates;
    },
    saveOrderMatches: async (receivedMatches) => {
      calls.push("saveOrderMatches");
      savedMatches = receivedMatches;
    },
    getProfileStatisticsData: async () => {
      calls.push("getProfileStatisticsData");
      return rows;
    },
  });

  const ordersPipeline: IOrdersPipeline = {
    execute: async (cookies) => {
      calls.push("orders");
      assert.equal(cookies, state.cookies);
      return orders;
    },
  };

  const matchingTool: IOrderMatchingTool = {
    execute: (receivedCandidates, receivedOrders) => {
      calls.push("matching");
      matchedCandidates = receivedCandidates;
      matchedOrders = receivedOrders;
      return matches;
    },
  };

  const statisticsTool: IProfileStatisticsTool = {
    execute: (receivedRows, now) => {
      calls.push("statistics");
      assert.equal(receivedRows, rows);
      assert.ok(now instanceof Date);
      return result;
    },
  };

  const service = new ProfileService(
    authService,
    repository,
    ordersPipeline,
    matchingTool,
    statisticsTool,
  );

  const actual = await service.execute();

  assert.equal(actual, result);
  assert.equal(matchedCandidates, candidates);
  assert.equal(matchedOrders, orders);
  assert.equal(savedMatches, matches);
  assert.deepEqual(calls, [
    "getInCartOffers",
    "auth",
    "orders",
    "matching",
    "saveOrderMatches",
    "getProfileStatisticsData",
    "statistics",
  ]);
});

test("ProfileService не сохраняет пустые совпадения, но возвращает статистику", async () => {
  const calls: string[] = [];
  const candidates = [candidate()];
  const orders = [order()];
  const rows = [statisticsRow()];
  const result = profileResult();
  const state = authState();

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      return state;
    },
  };

  const repository = createSearchResultRepository({
    getInCartOffers: async () => {
      calls.push("getInCartOffers");
      return candidates;
    },
    getProfileStatisticsData: async () => {
      calls.push("getProfileStatisticsData");
      return rows;
    },
  });

  const ordersPipeline: IOrdersPipeline = {
    execute: async () => {
      calls.push("orders");
      return orders;
    },
  };

  const matchingTool: IOrderMatchingTool = {
    execute: () => {
      calls.push("matching");
      return [];
    },
  };

  const statisticsTool: IProfileStatisticsTool = {
    execute: () => {
      calls.push("statistics");
      return result;
    },
  };

  const service = new ProfileService(
    authService,
    repository,
    ordersPipeline,
    matchingTool,
    statisticsTool,
  );

  const actual = await service.execute();

  assert.equal(actual, result);
  assert.deepEqual(calls, [
    "getInCartOffers",
    "auth",
    "orders",
    "matching",
    "getProfileStatisticsData",
    "statistics",
  ]);
});

test("ProfileService пробрасывает ошибку сохранения совпадений и не строит статистику", async () => {
  const calls: string[] = [];
  const candidates = [candidate()];
  const orders = [order()];
  const matches = [orderMatch()];
  const saveError = new Error("save failed");
  const state = authState();

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      return state;
    },
  };

  const repository = createSearchResultRepository({
    getInCartOffers: async () => {
      calls.push("getInCartOffers");
      return candidates;
    },
    saveOrderMatches: async () => {
      calls.push("saveOrderMatches");
      throw saveError;
    },
  });

  const ordersPipeline: IOrdersPipeline = {
    execute: async () => {
      calls.push("orders");
      return orders;
    },
  };

  const matchingTool: IOrderMatchingTool = {
    execute: () => {
      calls.push("matching");
      return matches;
    },
  };

  const service = new ProfileService(
    authService,
    repository,
    ordersPipeline,
    matchingTool,
    unusedProfileStatisticsTool(),
  );

  await assert.rejects(
    () => service.execute(),
    (error: unknown) => error === saveError,
  );
  assert.deepEqual(calls, [
    "getInCartOffers",
    "auth",
    "orders",
    "matching",
    "saveOrderMatches",
  ]);
});

test("ProfileService пробрасывает ошибки авторизации и загрузки заказов без сохранения и статистики", async () => {
  const candidates = [candidate()];
  const orders = [order()];
  const state = authState();
  const authError = new Error("auth failed");
  const ordersError = new Error("orders failed");

  const authFailureCalls: string[] = [];
  const authFailureRepository = createSearchResultRepository({
    getInCartOffers: async () => {
      authFailureCalls.push("getInCartOffers");
      return candidates;
    },
  });
  const authFailureService = new ProfileService(
    {
      ensureAuthenticated: async () => {
        authFailureCalls.push("auth");
        throw authError;
      },
    },
    authFailureRepository,
    {
      execute: async () => {
        authFailureCalls.push("orders");
        return orders;
      },
    },
    {
      execute: () => {
        authFailureCalls.push("matching");
        return [];
      },
    },
    {
      execute: () => {
        authFailureCalls.push("statistics");
        return profileResult();
      },
    },
  );

  await assert.rejects(
    () => authFailureService.execute(),
    (error: unknown) => error === authError,
  );
  assert.deepEqual(authFailureCalls, ["getInCartOffers", "auth"]);

  const ordersFailureCalls: string[] = [];
  const ordersFailureRepository = createSearchResultRepository({
    getInCartOffers: async () => {
      ordersFailureCalls.push("getInCartOffers");
      return candidates;
    },
  });
  const ordersFailureService = new ProfileService(
    {
      ensureAuthenticated: async () => {
        ordersFailureCalls.push("auth");
        return state;
      },
    },
    ordersFailureRepository,
    {
      execute: async () => {
        ordersFailureCalls.push("orders");
        throw ordersError;
      },
    },
    {
      execute: () => {
        ordersFailureCalls.push("matching");
        return [];
      },
    },
    {
      execute: () => {
        ordersFailureCalls.push("statistics");
        return profileResult();
      },
    },
  );

  await assert.rejects(
    () => ordersFailureService.execute(),
    (error: unknown) => error === ordersError,
  );
  assert.deepEqual(ordersFailureCalls, [
    "getInCartOffers",
    "auth",
    "orders",
  ]);
});
