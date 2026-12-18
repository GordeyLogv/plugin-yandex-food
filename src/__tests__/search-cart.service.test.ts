import assert from "node:assert/strict";
import { test } from "node:test";

import { SearchCartService } from "../adapters/inbound/services/search-cart";

import type {
  IAuthService,
  ICartPipeline,
  INormalizedSearchCartCommand,
  ISearchCartOffer,
  ISearchResultRepository,
  IYandexFoodAuthState,
  IYandexFoodCartResult,
} from "../common/interfaces";

import { CommandEnum, SearchStateEnum, SessionProvider } from "../common/enums";

function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

function authState(): IYandexFoodAuthState {
  return {
    cookies: [],
    origins: [{ origin: "https://saved.example", localStorage: [] }],
  };
}

function offer(
  overrides: Partial<ISearchCartOffer> = {},
): ISearchCartOffer {
  return {
    searchId: 7,
    position: 2,
    status: "selected",
    placeSlug: "place-1",
    placeBusiness: "restaurant",
    menuItemId: 42,
    itemTitle: "Бургер",
    address: "ул. Тестовая, 1",
    coordinates: { latitude: 55.75, longitude: 37.62 },
    ...overrides,
  };
}

function cartResult(
  overrides: Partial<IYandexFoodCartResult> = {},
): IYandexFoodCartResult {
  return {
    cartId: "cart-1",
    positionId: 3,
    itemId: 42,
    quantity: 1,
    total: 500,
    ...overrides,
  };
}

function cartRequest(searchId = 7): INormalizedSearchCartCommand {
  return {
    command: CommandEnum.Search,
    state: SearchStateEnum.Cart,
    searchId,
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

function unusedCartPipeline(): ICartPipeline {
  return {
    execute: async () => unexpected("cartPipeline"),
  };
}

test("SearchCartService добавляет выбранный оффер в корзину и обновляет статус", async () => {
  const calls: string[] = [];
  const selectedOffer = offer();
  const state = authState();
  const result = cartResult();
  const normalizedRequest = cartRequest();

  const repository = createSearchResultRepository({
    getOfferForCart: async (searchId) => {
      calls.push("getOfferForCart");
      assert.equal(searchId, normalizedRequest.searchId);
      return selectedOffer;
    },
    updateStatus: async (searchId, position, status) => {
      calls.push("updateStatus");
      assert.equal(searchId, selectedOffer.searchId);
      assert.equal(position, selectedOffer.position);
      assert.equal(status, "in_cart");
    },
  });

  const authService: IAuthService = {
    ensureAuthenticated: async (provider) => {
      calls.push("auth");
      assert.equal(provider, SessionProvider.YandexFood);
      return state;
    },
  };

  const cartPipeline: ICartPipeline = {
    execute: async (cookies, input) => {
      calls.push("cart");
      assert.equal(cookies, state.cookies);
      assert.deepEqual(input, {
        placeSlug: selectedOffer.placeSlug,
        placeBusiness: selectedOffer.placeBusiness,
        itemId: selectedOffer.menuItemId,
        quantity: 1,
        coordinates: selectedOffer.coordinates,
      });
      return result;
    },
  };

  const service = new SearchCartService(
    repository,
    authService,
    cartPipeline,
  );

  const actual = await service.execute(normalizedRequest);

  assert.deepEqual(actual, {
    searchId: selectedOffer.searchId,
    position: selectedOffer.position,
    status: "in_cart",
    message: "Товар «Бургер» добавлен в корзину и ожидает оплаты.",
    cartId: "cart-1",
    positionId: 3,
    itemId: 42,
    quantity: 1,
    total: 500,
  });
  assert.deepEqual(calls, ["getOfferForCart", "auth", "cart", "updateStatus"]);
});

test("SearchCartService возвращает успех для оффера уже в корзине без проверок и вызовов зависимостей", async () => {
  const calls: string[] = [];
  const inCartOffer = offer({
    status: "in_cart",
    placeSlug: "   ",
    placeBusiness: null,
    menuItemId: null,
    coordinates: null,
  });

  const repository = createSearchResultRepository({
    getOfferForCart: async () => {
      calls.push("getOfferForCart");
      return inCartOffer;
    },
  });

  const service = new SearchCartService(
    repository,
    unusedAuthService(),
    unusedCartPipeline(),
  );

  const actual = await service.execute(cartRequest());

  assert.deepEqual(actual, {
    searchId: 7,
    position: 2,
    status: "in_cart",
    message: "Товар «Бургер» уже добавлен в корзину и ожидает оплаты.",
  });
  assert.deepEqual(calls, ["getOfferForCart"]);
});

test("SearchCartService отклоняет отсутствующий или невалидный выбранный оффер до авторизации", async () => {
  const noSelectedMessage =
    'В поиске "7" нет выбранного блюда. Сначала выберите блюдо через --state feedback.';

  const nullCalls: string[] = [];
  const nullRepository = createSearchResultRepository({
    getOfferForCart: async () => {
      nullCalls.push("getOfferForCart");
      return null;
    },
  });
  const nullService = new SearchCartService(
    nullRepository,
    unusedAuthService(),
    unusedCartPipeline(),
  );

  await assert.rejects(
    () => nullService.execute(cartRequest()),
    (error: unknown) =>
      error instanceof Error && error.message === noSelectedMessage,
  );
  assert.deepEqual(nullCalls, ["getOfferForCart"]);

  for (const status of ["offered", "ordered", "canceled"] as const) {
    const calls: string[] = [];
    const repository = createSearchResultRepository({
      getOfferForCart: async () => {
        calls.push("getOfferForCart");
        return offer({ status });
      },
    });
    const service = new SearchCartService(
      repository,
      unusedAuthService(),
      unusedCartPipeline(),
    );

    await assert.rejects(
      () => service.execute(cartRequest()),
      (error: unknown) =>
        error instanceof Error && error.message === noSelectedMessage,
    );
    assert.deepEqual(calls, ["getOfferForCart"]);
  }

  const validationCases: Array<{
    overrides: Partial<ISearchCartOffer>;
    message: string;
  }> = [
    {
      overrides: { placeSlug: "   " },
      message:
        "У заведения не указан slug; добавление в корзину невозможно.",
    },
    {
      overrides: { placeBusiness: null },
      message:
        "У заведения не указан тип бизнеса; добавление в корзину невозможно.",
    },
    {
      overrides: { placeBusiness: "   " },
      message:
        "У заведения не указан тип бизнеса; добавление в корзину невозможно.",
    },
    {
      overrides: { menuItemId: null },
      message:
        "Не удалось определить числовой id блюда для корзины. Повторите поиск, чтобы обновить данные меню.",
    },
    {
      overrides: { coordinates: null },
      message: "У сохранённого поиска нет координат. Повторите поиск.",
    },
  ];

  for (const testCase of validationCases) {
    const calls: string[] = [];
    const repository = createSearchResultRepository({
      getOfferForCart: async () => {
        calls.push("getOfferForCart");
        return offer(testCase.overrides);
      },
    });
    const service = new SearchCartService(
      repository,
      unusedAuthService(),
      unusedCartPipeline(),
    );

    await assert.rejects(
      () => service.execute(cartRequest()),
      (error: unknown) =>
        error instanceof Error && error.message === testCase.message,
    );
    assert.deepEqual(calls, ["getOfferForCart"]);
  }
});

test("SearchCartService пробрасывает ошибку авторизации без вызова корзины и обновления статуса", async () => {
  const calls: string[] = [];
  const authError = new Error("auth failed");

  const repository = createSearchResultRepository({
    getOfferForCart: async () => {
      calls.push("getOfferForCart");
      return offer();
    },
  });

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      throw authError;
    },
  };

  const cartPipeline: ICartPipeline = {
    execute: async () => {
      calls.push("cart");
      return cartResult();
    },
  };

  const service = new SearchCartService(
    repository,
    authService,
    cartPipeline,
  );

  await assert.rejects(
    () => service.execute(cartRequest()),
    (error: unknown) => error === authError,
  );
  assert.deepEqual(calls, ["getOfferForCart", "auth"]);
});

test("SearchCartService пробрасывает ошибку корзины и не обновляет статус", async () => {
  const calls: string[] = [];
  const cartError = new Error("cart failed");
  const state = authState();

  const repository = createSearchResultRepository({
    getOfferForCart: async () => {
      calls.push("getOfferForCart");
      return offer();
    },
  });

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      return state;
    },
  };

  const cartPipeline: ICartPipeline = {
    execute: async () => {
      calls.push("cart");
      throw cartError;
    },
  };

  const service = new SearchCartService(
    repository,
    authService,
    cartPipeline,
  );

  await assert.rejects(
    () => service.execute(cartRequest()),
    (error: unknown) => error === cartError,
  );
  assert.deepEqual(calls, ["getOfferForCart", "auth", "cart"]);
});

test("SearchCartService сообщает об ошибке обновления статуса после успешного добавления", async () => {
  const calls: string[] = [];
  const state = authState();

  const repository = createSearchResultRepository({
    getOfferForCart: async () => {
      calls.push("getOfferForCart");
      return offer();
    },
    updateStatus: async () => {
      calls.push("updateStatus");
      throw new Error("database failed");
    },
  });

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      return state;
    },
  };

  const cartPipeline: ICartPipeline = {
    execute: async () => {
      calls.push("cart");
      return cartResult();
    },
  };

  const service = new SearchCartService(
    repository,
    authService,
    cartPipeline,
  );

  await assert.rejects(
    () => service.execute(cartRequest()),
    (error: unknown) =>
      error instanceof Error &&
      error.message ===
        "Товар добавлен в корзину, но статус в БД не обновлён. Проверьте корзину перед повторной попыткой.",
  );
  assert.deepEqual(calls, ["getOfferForCart", "auth", "cart", "updateStatus"]);
});
