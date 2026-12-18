import assert from "node:assert/strict";
import { test } from "node:test";

import { SearchPipeline } from "../adapters/outbound/pipelines";

import type {
  IYandexFoodAddressNormalizationAdapter,
  IYandexFoodAddressesAdapter,
  IYandexFoodCoordinates,
  IYandexFoodNormalizedAddress,
  IYandexFoodProfileAddress,
  IYandexFoodSearchAdapter,
  IYandexFoodSearchPlace,
} from "../common/interfaces";

import { createPipelineBrowserHarness, unexpected } from "./pipeline.fixtures.js";

function coordinates(
  latitude = 55.75,
  longitude = 37.62,
): IYandexFoodCoordinates {
  return { latitude, longitude };
}

function normalizedAddress(
  fullText = "Москва, Тверская улица, 1",
  point = coordinates(),
): IYandexFoodNormalizedAddress {
  return { fullText, coordinates: point };
}

function profileAddress(
  overrides: Partial<IYandexFoodProfileAddress> = {},
): IYandexFoodProfileAddress {
  return {
    typeId: 1,
    fullText: "Домашний адрес",
    coordinates: coordinates(55.7, 37.6),
    ...overrides,
  };
}

function searchPlace(): IYandexFoodSearchPlace {
  return {
    slug: "place",
    brandSlug: null,
    title: "Кафе",
    business: null,
    available: true,
    availableTo: null,
    url: null,
    delivery: null,
    priceCategory: null,
    tags: [],
    lowerMeta: [],
    pictureUrl: null,
    rating: null,
    ratingCount: null,
    deliveryInfo: null,
    items: [],
  };
}

function addressesAdapter(
  execute: IYandexFoodAddressesAdapter["execute"],
): IYandexFoodAddressesAdapter {
  return { execute };
}

function normalizationAdapter(
  execute: IYandexFoodAddressNormalizationAdapter["execute"],
): IYandexFoodAddressNormalizationAdapter {
  return { execute };
}

function searchAdapter(
  execute: IYandexFoodSearchAdapter["execute"],
): IYandexFoodSearchAdapter {
  return { execute };
}

test("SearchPipeline нормализует явный адрес и выполняет поиск", async () => {
  const harness = createPipelineBrowserHarness();
  const resolved = normalizedAddress();
  const places = [searchPlace()];
  const query = "пицца";

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async () => unexpected("addresses")),
    normalizationAdapter(async (page, address) => {
      harness.calls.push("normalize");
      assert.equal(page, harness.authorizedPage);
      assert.equal(address, "Тверская 1");
      return resolved;
    }),
    searchAdapter(async (page, receivedQuery, point) => {
      harness.calls.push("search");
      assert.equal(page, harness.authorizedPage);
      assert.equal(receivedQuery, query);
      assert.equal(point, resolved.coordinates);
      return places;
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(
    harness.cookies,
    query,
    "Тверская 1",
  );

  assert.deepEqual(result, {
    query,
    address: resolved.fullText,
    coordinates: resolved.coordinates,
    places,
  });
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "normalize",
    "search",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SearchPipeline передаёт пустую строку адреса в нормализацию, а не в домашний адрес", async () => {
  const harness = createPipelineBrowserHarness();
  const resolved = normalizedAddress("Москва");
  const places = [searchPlace()];

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async () => unexpected("addresses")),
    normalizationAdapter(async (page, address) => {
      harness.calls.push("normalize");
      assert.equal(page, harness.authorizedPage);
      assert.equal(address, "");
      return resolved;
    }),
    searchAdapter(async () => {
      harness.calls.push("search");
      return places;
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, "суп", "");

  assert.equal(result.address, "Москва");
  assert.equal(result.places, places);
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "normalize",
    "search",
    "close",
  ]);
});

test("SearchPipeline использует домашний адрес профиля, если адрес не передан", async () => {
  const harness = createPipelineBrowserHarness();
  const home = profileAddress({ typeId: 1, fullText: "Дом" });
  const places = [searchPlace()];
  const query = "бургер";

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async (page) => {
      harness.calls.push("addresses");
      assert.equal(page, harness.authorizedPage);
      return [profileAddress({ typeId: 2, fullText: "Работа" }), home];
    }),
    normalizationAdapter(async () => unexpected("normalize")),
    searchAdapter(async (page, receivedQuery, point) => {
      harness.calls.push("search");
      assert.equal(page, harness.authorizedPage);
      assert.equal(receivedQuery, query);
      assert.equal(point, home.coordinates);
      return places;
    }),
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, query);

  assert.deepEqual(result, {
    query,
    address: "Дом",
    coordinates: home.coordinates,
    places,
  });
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "addresses",
    "search",
    "close",
  ]);
});

test("SearchPipeline завершает работу ошибкой, если домашнего адреса нет", async () => {
  const harness = createPipelineBrowserHarness();

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async () => {
      harness.calls.push("addresses");
      return [profileAddress({ typeId: 2 })];
    }),
    normalizationAdapter(async () => unexpected("normalize")),
    searchAdapter(async () => unexpected("search")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, "кофе"),
    { message: "В профиле нет домашнего адреса" },
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "addresses",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SearchPipeline закрывает браузер и пробрасывает ошибку нормализации", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("normalize failed");

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async () => unexpected("addresses")),
    normalizationAdapter(async () => {
      harness.calls.push("normalize");
      throw error;
    }),
    searchAdapter(async () => unexpected("search")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, "кофе", "адрес"),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "normalize",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SearchPipeline закрывает браузер и пробрасывает ошибку поиска", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("search failed");

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async () => unexpected("addresses")),
    normalizationAdapter(async (page, address) => {
      harness.calls.push("normalize");
      assert.equal(page, harness.authorizedPage);
      assert.equal(address, "адрес");
      return normalizedAddress();
    }),
    searchAdapter(async () => {
      harness.calls.push("search");
      throw error;
    }),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, "кофе", "адрес"),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "normalize",
    "search",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SearchPipeline закрывает браузер и пробрасывает ошибку получения домашнего адреса", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("addresses failed");

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    addressesAdapter(async () => {
      harness.calls.push("addresses");
      throw error;
    }),
    normalizationAdapter(async () => unexpected("normalize")),
    searchAdapter(async () => unexpected("search")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, "кофе"),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "addresses",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SearchPipeline закрывает браузер и пробрасывает ошибку установки кук", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("cookies failed");

  const pipeline = new SearchPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter({
      execute: async () => {
        harness.calls.push("cookies");
        throw error;
      },
    }),
    addressesAdapter(async () => unexpected("addresses")),
    normalizationAdapter(async () => unexpected("normalize")),
    searchAdapter(async () => unexpected("search")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, "кофе", "адрес"),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("SearchPipeline не закрывает браузер, если он не был создан", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("browser failed");

  const pipeline = new SearchPipeline(
    harness.browserAdapter({
      execute: async () => {
        harness.calls.push("browser");
        throw error;
      },
    }),
    harness.cookiesAdapter(),
    addressesAdapter(async () => unexpected("addresses")),
    normalizationAdapter(async () => unexpected("normalize")),
    searchAdapter(async () => unexpected("search")),
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, "кофе", "адрес"),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser"]);
  assert.deepEqual(harness.closedBrowsers, []);
});
