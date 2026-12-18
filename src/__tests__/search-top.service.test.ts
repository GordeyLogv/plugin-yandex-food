import assert from "node:assert/strict";
import { test } from "node:test";

import { SearchTopService } from "../adapters/inbound/services/search-top";

import type {
  IAuthService,
  IEnrichmentPipeline,
  INormalizedSearchCommand,
  IOfferSelectionResult,
  IOfferSelectionTool,
  ISearchCompactResult,
  ISearchCompactResultInput,
  ISearchCompactResultMapper,
  ISearchPipeline,
  ISearchResultRepository,
  IYandexFoodAuthState,
  IYandexFoodCoordinates,
  IYandexFoodSearchResult,
} from "../common/interfaces";

import {
  CommandEnum,
  OfferSelectionStrategyEnum,
  SearchStateEnum,
  SessionProvider,
} from "../common/enums";

function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

function authState(): IYandexFoodAuthState {
  return {
    cookies: [],
    origins: [{ origin: "https://saved.example", localStorage: [] }],
  };
}

function coordinates(): IYandexFoodCoordinates {
  return { latitude: 55.75, longitude: 37.62 };
}

function selectionResult(): IOfferSelectionResult {
  return {
    offers: [],
    stats: {
      places: 0,
      offers: 0,
      considered: 0,
      rejected: {
        total: 0,
        byReason: {},
      },
    },
  };
}

function compactResult(
  overrides: Partial<ISearchCompactResult> = {},
): ISearchCompactResult {
  return {
    query: "пицца",
    address: "ул. Тверская, 1",
    strategy: OfferSelectionStrategyEnum.BestValue,
    summary: {
      found: 0,
      places: 0,
      rejected: 0,
      reasons: [],
      considered: 0,
      topCount: 0,
    },
    offers: [],
    ...overrides,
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

test("SearchTopService проходит поиск, обогащение, отбор, маппинг и сохранение результата", async () => {
  const calls: string[] = [];
  const state = authState();
  const responseCoordinates = coordinates();
  const originalPlaces: never[] = [];
  const enrichedPlaces: never[] = [];
  const searchResult: IYandexFoodSearchResult = {
    query: "пицца",
    address: "ул. Тверская, 1",
    coordinates: responseCoordinates,
    places: originalPlaces,
  };
  const selection = selectionResult();
  const mapped = compactResult();
  const captured: {
    mapperInput: ISearchCompactResultInput | null;
    createdResult: ISearchCompactResult | null;
    createdOffers: IOfferSelectionResult["offers"] | null;
    createdCoordinates: IYandexFoodCoordinates | null;
  } = {
    mapperInput: null,
    createdResult: null,
    createdOffers: null,
    createdCoordinates: null,
  };

  const normalizedRequest: INormalizedSearchCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Top,
    message: "пицца",
    strategy: OfferSelectionStrategyEnum.BestValue,
    address: "ул. Тверская, 1",
  };

  const authService: IAuthService = {
    ensureAuthenticated: async (provider) => {
      calls.push("auth");
      assert.equal(provider, SessionProvider.YandexFood);
      return state;
    },
  };

  const searchPipeline: ISearchPipeline = {
    execute: async (cookies, query, address) => {
      calls.push("search");
      assert.equal(cookies, state.cookies);
      assert.equal(query, normalizedRequest.message);
      assert.equal(address, normalizedRequest.address);
      return searchResult;
    },
  };

  const enrichmentPipeline: IEnrichmentPipeline = {
    execute: async (cookies, receivedCoordinates, places) => {
      calls.push("enrichment");
      assert.equal(cookies, state.cookies);
      assert.equal(receivedCoordinates, responseCoordinates);
      assert.equal(places, originalPlaces);
      return {
        places: enrichedPlaces,
        skipped: { unavailable: 1, noItems: 2, budget: 3, failed: 4 },
      };
    },
  };

  const offerSelectionTool: IOfferSelectionTool = {
    execute: (places, strategy, query) => {
      calls.push("selection");
      assert.equal(places, enrichedPlaces);
      assert.equal(strategy, normalizedRequest.strategy);
      assert.equal(query, normalizedRequest.message);
      return selection;
    },
  };

  const mapper: ISearchCompactResultMapper = {
    map: (input) => {
      calls.push("mapper");
      captured.mapperInput = input;
      return mapped;
    },
  };

  const repository = createSearchResultRepository({
    create: async (provider, result, offers, receivedCoordinates) => {
      calls.push("create");
      assert.equal(provider, SessionProvider.YandexFood);
      captured.createdResult = result;
      captured.createdOffers = offers;
      captured.createdCoordinates = receivedCoordinates;
      return 42;
    },
  });

  const service = new SearchTopService(
    authService,
    searchPipeline,
    enrichmentPipeline,
    offerSelectionTool,
    mapper,
    repository,
  );

  const actual = await service.execute(normalizedRequest);

  assert.deepEqual(actual, { ...mapped, searchId: 42 });
  assert.ok(captured.mapperInput);
  assert.equal(captured.mapperInput.query, searchResult.query);
  assert.equal(captured.mapperInput.address, searchResult.address);
  assert.equal(captured.mapperInput.strategy, normalizedRequest.strategy);
  assert.equal(captured.mapperInput.userQuery, normalizedRequest.message);
  assert.equal(captured.mapperInput.selectionResult, selection);
  assert.equal(captured.createdResult, mapped);
  assert.equal(captured.createdOffers, selection.offers);
  assert.equal(captured.createdCoordinates, responseCoordinates);
  assert.deepEqual(calls, [
    "auth",
    "search",
    "enrichment",
    "selection",
    "mapper",
    "create",
  ]);
});

test("SearchTopService передаёт отсутствующий адрес и сохраняет пустой результат с сообщением", async () => {
  const calls: string[] = [];
  const state = authState();
  const responseCoordinates = coordinates();
  const searchResult: IYandexFoodSearchResult = {
    query: "суши",
    address: "Москва",
    coordinates: responseCoordinates,
    places: [],
  };
  const selection = selectionResult();
  const mapped = compactResult({
    query: "суши",
    address: "Москва",
    message: "Ничего не найдено",
  });
  let searchArguments: unknown[] | null = null;

  const normalizedRequest: INormalizedSearchCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Top,
    message: "суши",
    strategy: OfferSelectionStrategyEnum.ProteinLight,
  };

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      return state;
    },
  };

  const searchPipeline: ISearchPipeline = {
    execute: async (cookies, query, address) => {
      calls.push("search");
      searchArguments = [cookies, query, address];
      return searchResult;
    },
  };

  const enrichmentPipeline: IEnrichmentPipeline = {
    execute: async () => {
      calls.push("enrichment");
      return {
        places: [],
        skipped: { unavailable: 0, noItems: 0, budget: 0, failed: 0 },
      };
    },
  };

  const offerSelectionTool: IOfferSelectionTool = {
    execute: () => {
      calls.push("selection");
      return selection;
    },
  };

  const mapper: ISearchCompactResultMapper = {
    map: () => {
      calls.push("mapper");
      return mapped;
    },
  };

  const repository = createSearchResultRepository({
    create: async (provider, result, offers) => {
      calls.push("create");
      assert.equal(provider, SessionProvider.YandexFood);
      assert.equal(result, mapped);
      assert.equal(offers, selection.offers);
      return 99;
    },
  });

  const service = new SearchTopService(
    authService,
    searchPipeline,
    enrichmentPipeline,
    offerSelectionTool,
    mapper,
    repository,
  );

  const actual = await service.execute(normalizedRequest);

  assert.deepEqual(searchArguments, [state.cookies, "суши", undefined]);
  assert.deepEqual(actual, { ...mapped, searchId: 99 });
  assert.equal(actual.message, "Ничего не найдено");
  assert.deepEqual(calls, [
    "auth",
    "search",
    "enrichment",
    "selection",
    "mapper",
    "create",
  ]);
});

test("SearchTopService пробрасывает ошибку обогащения и не вызывает последующие шаги", async () => {
  const calls: string[] = [];
  const enrichmentError = new Error("enrichment failed");
  const state = authState();
  const normalizedRequest: INormalizedSearchCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Top,
    message: "пицца",
    strategy: OfferSelectionStrategyEnum.BestValue,
    address: "ул. Тверская, 1",
  };

  const authService: IAuthService = {
    ensureAuthenticated: async () => {
      calls.push("auth");
      return state;
    },
  };

  const searchPipeline: ISearchPipeline = {
    execute: async () => {
      calls.push("search");
      return {
        query: "пицца",
        address: "ул. Тверская, 1",
        coordinates: coordinates(),
        places: [],
      };
    },
  };

  const enrichmentPipeline: IEnrichmentPipeline = {
    execute: async () => {
      calls.push("enrichment");
      throw enrichmentError;
    },
  };

  const offerSelectionTool: IOfferSelectionTool = {
    execute: () => unexpected("offerSelectionTool"),
  };

  const mapper: ISearchCompactResultMapper = {
    map: () => unexpected("mapper"),
  };

  const repository = createSearchResultRepository({});

  const service = new SearchTopService(
    authService,
    searchPipeline,
    enrichmentPipeline,
    offerSelectionTool,
    mapper,
    repository,
  );

  await assert.rejects(
    () => service.execute(normalizedRequest),
    (error: unknown) => error === enrichmentError,
  );
  assert.deepEqual(calls, ["auth", "search", "enrichment"]);
});

test("SearchTopService не вызывает последующие шаги и сохранение при ошибке любого этапа", async () => {
  const stages = [
    "auth",
    "search",
    "enrichment",
    "selection",
    "mapper",
    "create",
  ] as const;
  const stepError = new Error("step failed");
  const request: INormalizedSearchCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Top,
    message: "пицца",
    strategy: OfferSelectionStrategyEnum.BestValue,
    address: "ул. Тверская, 1",
  };
  const state = authState();
  const responseCoordinates = coordinates();
  const searchResult: IYandexFoodSearchResult = {
    query: "пицца",
    address: "ул. Тверская, 1",
    coordinates: responseCoordinates,
    places: [],
  };
  const selection = selectionResult();
  const mapped = compactResult();

  for (const failAt of stages) {
    const calls: string[] = [];
    const fail = (stage: (typeof stages)[number]): void => {
      calls.push(stage);
      if (failAt === stage) {
        throw stepError;
      }
    };

    const authService: IAuthService = {
      ensureAuthenticated: async () => {
        fail("auth");
        return state;
      },
    };
    const searchPipeline: ISearchPipeline = {
      execute: async () => {
        fail("search");
        return searchResult;
      },
    };
    const enrichmentPipeline: IEnrichmentPipeline = {
      execute: async () => {
        fail("enrichment");
        return {
          places: [],
          skipped: { unavailable: 0, noItems: 0, budget: 0, failed: 0 },
        };
      },
    };
    const offerSelectionTool: IOfferSelectionTool = {
      execute: () => {
        fail("selection");
        return selection;
      },
    };
    const mapper: ISearchCompactResultMapper = {
      map: () => {
        fail("mapper");
        return mapped;
      },
    };
    const repository = createSearchResultRepository({
      create: async () => {
        fail("create");
        return 1;
      },
    });

    const service = new SearchTopService(
      authService,
      searchPipeline,
      enrichmentPipeline,
      offerSelectionTool,
      mapper,
      repository,
    );

    await assert.rejects(
      () => service.execute(request),
      (error: unknown) => error === stepError,
    );
    assert.deepEqual(
      calls,
      stages.slice(0, stages.indexOf(failAt) + 1),
      `этап ${failAt}`,
    );
  }
});
