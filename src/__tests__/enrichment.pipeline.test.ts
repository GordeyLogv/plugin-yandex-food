import assert from "node:assert/strict";
import { test } from "node:test";

import { EnrichmentPipeline } from "../adapters/outbound/pipelines";

import type {
  IQueueOptions,
  IQueueTool,
  IYandexFoodCoordinates,
  IYandexFoodMenuAdapter,
  IYandexFoodMenuNutritionItem,
  IYandexFoodNutrition,
  IYandexFoodPlaceCard,
  IYandexFoodPlaceCardAdapter,
  IYandexFoodPlaceDelivery,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../common/interfaces";

import { createPipelineBrowserHarness, unexpected } from "./pipeline.fixtures.js";

function coordinates(): IYandexFoodCoordinates {
  return { latitude: 55.75, longitude: 37.62 };
}

function delivery(): IYandexFoodPlaceDelivery {
  return {
    minimalOrderCost: 500,
    freeDeliveryFrom: 1000,
    steps: [{ minOrderCost: 0, maxOrderCost: 1000, deliveryCost: 149 }],
    smallOrderFee: null,
    serviceFee: "0",
    deliveryMinutes: { min: 30, max: 50 },
    conditionsText: "Условия доставки",
    promos: ["Промо"],
  };
}

function nutrition(): IYandexFoodNutrition {
  return {
    per100g: {
      calories: 250,
      proteins: 10,
      fats: 8,
      carbohydrates: 30,
    },
    isEstimated: false,
    sourceDescription: "меню",
  };
}

function searchItem(
  overrides: Partial<IYandexFoodSearchItem> = {},
): IYandexFoodSearchItem {
  return {
    id: "item-1",
    publicId: "public-1",
    title: "Блюдо",
    price: "500",
    priceValue: 500,
    oldPrice: null,
    oldPriceValue: null,
    priceDiscount: null,
    weight: null,
    weightGrams: null,
    categoryNames: [],
    pictureUrl: null,
    nutrition: null,
    menuItemId: null,
    ...overrides,
  };
}

function searchPlace(
  overrides: Partial<IYandexFoodSearchPlace> = {},
): IYandexFoodSearchPlace {
  return {
    slug: "place",
    brandSlug: "brand",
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
    items: [searchItem()],
    ...overrides,
  };
}

function menuItem(
  overrides: Partial<IYandexFoodMenuNutritionItem> = {},
): IYandexFoodMenuNutritionItem {
  return {
    publicId: "public-1",
    weightGrams: 250,
    nutrients: {
      calories: 250,
      proteins: 10,
      fats: 8,
      carbohydrates: 30,
    },
    isEstimated: false,
    sourceDescription: "меню",
    categoryNames: ["Категория"],
    menuItemId: 101,
    ...overrides,
  };
}

function placeCard(
  overrides: Partial<IYandexFoodPlaceCard> = {},
): IYandexFoodPlaceCard {
  return {
    delivery: delivery(),
    rating: 4.8,
    ratingCount: 120,
    ...overrides,
  };
}

function menuAdapter(
  execute: IYandexFoodMenuAdapter["execute"],
): IYandexFoodMenuAdapter {
  return { execute };
}

function placeCardAdapter(
  execute: IYandexFoodPlaceCardAdapter["execute"],
): IYandexFoodPlaceCardAdapter {
  return { execute };
}

function createQueueTool(
  calls: string[],
  beforeTasks?: () => void,
): {
  tool: IQueueTool;
  options: Array<IQueueOptions | undefined>;
  taskCounts: number[];
} {
  const options: Array<IQueueOptions | undefined> = [];
  const taskCounts: number[] = [];

  return {
    options,
    taskCounts,
    tool: {
      async execute<T>(
        tasks: ReadonlyArray<() => Promise<T>>,
        receivedOptions?: IQueueOptions,
      ): Promise<PromiseSettledResult<T>[]> {
        calls.push("queue");
        options.push(receivedOptions);
        taskCounts.push(tasks.length);
        beforeTasks?.();
        return Promise.allSettled(tasks.map((task) => task()));
      },
    },
  };
}

test("EnrichmentPipeline возвращает пустой результат без запуска браузера для пустого списка мест", async () => {
  const harness = createPipelineBrowserHarness();

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async () => unexpected("card")),
    { execute: async () => unexpected("queue") },
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), []);

  assert.deepEqual(result, {
    places: [],
    skipped: { unavailable: 0, noItems: 0, budget: 0, failed: 0 },
  });
  assert.deepEqual(harness.calls, []);
});

test("EnrichmentPipeline обогащает место карточкой и меню, объединяя дубли КБЖУ", async () => {
  const harness = createPipelineBrowserHarness();
  const point = coordinates();
  const card = placeCard();
  const firstMenu = menuItem({
    publicId: "public-1",
    menuItemId: 101,
    weightGrams: 250,
    categoryNames: ["Пицца"],
  });
  const duplicateMenu = menuItem({
    publicId: "public-1",
    menuItemId: 999,
    weightGrams: 999,
    categoryNames: ["Выпечка", "Пицца"],
  });
  const place = searchPlace({
    items: [
      searchItem({ publicId: "public-1" }),
      searchItem({
        publicId: "public-2",
        menuItemId: 5,
        weightGrams: 100,
        categoryNames: ["Исходная"],
      }),
      searchItem({ publicId: null }),
    ],
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async (page, slug, receivedPoint) => {
      harness.calls.push("menu");
      assert.equal(page, harness.authorizedPage);
      assert.equal(slug, "place");
      assert.equal(receivedPoint, point);
      return [
        firstMenu,
        duplicateMenu,
        menuItem({ publicId: "unknown" }),
        menuItem({ publicId: null }),
      ];
    }),
    placeCardAdapter(async (page, slug, receivedPoint) => {
      harness.calls.push("card");
      assert.equal(page, harness.authorizedPage);
      assert.equal(slug, "brand");
      assert.equal(receivedPoint, point);
      return card;
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, point, [place]);

  assert.deepEqual(queue.options, [{ concurrency: 3, delayMs: 150 }]);
  assert.deepEqual(queue.taskCounts, [1]);
  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 0,
  });
  assert.equal(result.places[0].deliveryInfo, card.delivery);
  assert.equal(result.places[0].rating, 4.8);
  assert.equal(result.places[0].ratingCount, 120);
  assert.deepEqual(result.places[0].items[0], {
    ...place.items[0],
    menuItemId: 101,
    weightGrams: 250,
    categoryNames: ["Пицца", "Выпечка"],
    nutrition: {
      per100g: firstMenu.nutrients as IYandexFoodNutrition["per100g"],
      isEstimated: false,
      sourceDescription: "меню",
    },
  });
  assert.deepEqual(result.places[0].items[1], {
    ...place.items[1],
    nutrition: null,
  });
  assert.deepEqual(result.places[0].items[2], place.items[2]);
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "card",
    "menu",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("EnrichmentPipeline сохраняет исходные поля пропущенных мест и приоритет причин", async () => {
  const harness = createPipelineBrowserHarness();
  const originalDelivery = delivery();
  const originalNutrition = nutrition();
  const noItems = searchPlace({
    items: [],
    available: false,
    deliveryInfo: originalDelivery,
    rating: 4.1,
    ratingCount: 11,
  });
  const unavailable = searchPlace({
    available: false,
    deliveryInfo: originalDelivery,
    rating: 4.2,
    ratingCount: 12,
    items: [searchItem({ nutrition: originalNutrition })],
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async () => unexpected("card")),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    noItems,
    unavailable,
  ]);

  assert.deepEqual(result.places, [noItems, unavailable]);
  assert.deepEqual(result.skipped, {
    unavailable: 1,
    noItems: 1,
    budget: 0,
    failed: 0,
  });
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("EnrichmentPipeline пропускает место по бюджету и сохраняет его исходные поля", async () => {
  const harness = createPipelineBrowserHarness();
  const originalNow = Date.now;
  let now = 1_000_000;

  Date.now = () => now;

  try {
    const originalDelivery = delivery();
    const place = searchPlace({
      available: true,
      items: [searchItem({ nutrition: nutrition() })],
      deliveryInfo: originalDelivery,
      rating: 4.5,
      ratingCount: 20,
    });
    const queue = createQueueTool(harness.calls, () => {
      now += 5 * 60 * 1000 + 1;
    });

    const pipeline = new EnrichmentPipeline(
      harness.browserAdapter(),
      harness.cookiesAdapter(),
      menuAdapter(async () => unexpected("menu")),
      placeCardAdapter(async () => unexpected("card")),
      queue.tool,
      harness.closeAdapter(),
    );

    const result = await pipeline.execute(harness.cookies, coordinates(), [
      place,
    ]);

    assert.deepEqual(result.places, [place]);
    assert.deepEqual(result.skipped, {
      unavailable: 0,
      noItems: 0,
      budget: 1,
      failed: 0,
    });
    assert.deepEqual(harness.calls, [
      "browser",
      "cookies",
      "queue",
      "close",
    ]);
  } finally {
    Date.now = originalNow;
  }
});

test("EnrichmentPipeline не вызывает карточку при отсутствии brandSlug и применяет меню", async () => {
  const harness = createPipelineBrowserHarness();
  const menu = menuItem();
  const place = searchPlace({
    brandSlug: null,
    slug: "place",
    items: [searchItem({ publicId: "public-1" })],
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async (page, slug) => {
      harness.calls.push("menu");
      assert.equal(page, harness.authorizedPage);
      assert.equal(slug, "place");
      return [menu];
    }),
    placeCardAdapter(async () => unexpected("card")),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    place,
  ]);

  assert.equal(result.places[0].rating, null);
  assert.equal(result.places[0].deliveryInfo, null);
  assert.equal(result.places[0].ratingCount, null);
  assert.deepEqual(result.places[0].items[0], {
    ...place.items[0],
    menuItemId: 101,
    weightGrams: 250,
    categoryNames: ["Категория"],
    nutrition: {
      per100g: menu.nutrients as IYandexFoodNutrition["per100g"],
      isEstimated: false,
      sourceDescription: "меню",
    },
  });
  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 0,
  });
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "menu",
    "close",
  ]);
});

test("EnrichmentPipeline не вызывает меню при пустом slug и применяет карточку", async () => {
  const harness = createPipelineBrowserHarness();
  const card = placeCard();
  const place = searchPlace({
    brandSlug: "brand",
    slug: "",
    items: [
      searchItem({
        publicId: "public-1",
        menuItemId: 5,
        weightGrams: 100,
        categoryNames: ["Исходная"],
      }),
    ],
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async (page, slug) => {
      harness.calls.push("card");
      assert.equal(page, harness.authorizedPage);
      assert.equal(slug, "brand");
      return card;
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    place,
  ]);

  assert.equal(result.places[0].deliveryInfo, card.delivery);
  assert.equal(result.places[0].rating, 4.8);
  assert.equal(result.places[0].ratingCount, 120);
  assert.deepEqual(result.places[0].items[0], {
    ...place.items[0],
    nutrition: null,
  });
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "card",
    "close",
  ]);
});

test("EnrichmentPipeline возвращает место без изменений, если нет brandSlug и slug", async () => {
  const harness = createPipelineBrowserHarness();
  const place = searchPlace({
    brandSlug: null,
    slug: "",
    deliveryInfo: delivery(),
    rating: 4.4,
    ratingCount: 14,
    items: [searchItem({ nutrition: nutrition() })],
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async () => unexpected("card")),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    place,
  ]);

  assert.deepEqual(result.places, [place]);
  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 0,
  });
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "close",
  ]);
});

test("EnrichmentPipeline считает частичный сбой карточки и успех меню ошибкой места", async () => {
  const harness = createPipelineBrowserHarness();
  const good = searchPlace({
    brandSlug: "good-brand",
    slug: "good-place",
  });
  const bad = searchPlace({
    brandSlug: "bad-brand",
    slug: "bad-place",
    deliveryInfo: delivery(),
    rating: 4.3,
    ratingCount: 13,
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async (page, slug) => {
      assert.equal(page, harness.authorizedPage);
      return [menuItem({ categoryNames: [slug] })];
    }),
    placeCardAdapter(async (page, slug) => {
      assert.equal(page, harness.authorizedPage);
      if (slug === "bad-brand") {
        throw new Error("card failed");
      }
      return placeCard();
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    good,
    bad,
  ]);

  assert.deepEqual(result.places[1], bad);
  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 1,
  });
  assert.equal(result.places[0].rating, 4.8);
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "close",
  ]);
});

test("EnrichmentPipeline считает частичный сбой меню и успех карточки ошибкой места", async () => {
  const harness = createPipelineBrowserHarness();
  const good = searchPlace({
    brandSlug: "good-brand",
    slug: "good-place",
  });
  const bad = searchPlace({
    brandSlug: "bad-brand",
    slug: "bad-place",
    deliveryInfo: delivery(),
    rating: 4.3,
    ratingCount: 13,
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async (page, slug) => {
      assert.equal(page, harness.authorizedPage);
      if (slug === "bad-place") {
        throw new Error("menu failed");
      }
      return [menuItem()];
    }),
    placeCardAdapter(async (page) => {
      assert.equal(page, harness.authorizedPage);
      return placeCard();
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    good,
    bad,
  ]);

  assert.deepEqual(result.places[1], bad);
  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 1,
  });
  assert.equal(result.places[0].rating, 4.8);
});

test("EnrichmentPipeline считает сбой обоих запросов ошибкой места при успехе другого", async () => {
  const harness = createPipelineBrowserHarness();
  const good = searchPlace();
  const bad = searchPlace({
    brandSlug: "bad-brand",
    slug: "bad-place",
    rating: 4.3,
    ratingCount: 13,
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async (page, slug) => {
      assert.equal(page, harness.authorizedPage);
      if (slug === "bad-place") {
        throw new Error("menu failed");
      }
      return [menuItem()];
    }),
    placeCardAdapter(async (page, slug) => {
      assert.equal(page, harness.authorizedPage);
      if (slug === "bad-brand") {
        throw new Error("card failed");
      }
      return placeCard();
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    good,
    bad,
  ]);

  assert.deepEqual(result.places[1], bad);
  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 1,
  });
});

test("EnrichmentPipeline выбрасывает ошибку, если все заведения не удалось обогатить", async () => {
  const harness = createPipelineBrowserHarness();
  const place = searchPlace({
    brandSlug: "bad-brand",
    slug: "bad-place",
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async () => {
      throw new Error("menu failed");
    }),
    placeCardAdapter(async () => {
      throw new Error("card failed");
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, coordinates(), [place]),
    { message: "Обогащение не удалось ни для одного заведения" },
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("EnrichmentPipeline подсчитывает все причины пропуска и успешное обогащение вместе", async () => {
  const harness = createPipelineBrowserHarness();
  const originalNow = Date.now;
  let now = 100_000;

  Date.now = () => now;

  try {
    const success = searchPlace({
      brandSlug: "good-brand",
      slug: "good-place",
    });
    const noItems = searchPlace({ items: [] });
    const unavailable = searchPlace({ available: false });
    const failed = searchPlace({
      brandSlug: "bad-brand",
      slug: "bad-place",
    });
    const budget = searchPlace({
      brandSlug: "budget-brand",
      slug: "budget-place",
    });
    const places = [success, noItems, unavailable, failed, budget];
    const calls: string[] = [];

    const pipeline = new EnrichmentPipeline(
      harness.browserAdapter(),
      harness.cookiesAdapter(),
      menuAdapter(async (page, slug) => {
        assert.equal(page, harness.authorizedPage);
        if (slug === "bad-place") {
          throw new Error("menu failed");
        }
        return [menuItem()];
      }),
      placeCardAdapter(async (page, slug) => {
        assert.equal(page, harness.authorizedPage);
        if (slug === "bad-brand") {
          throw new Error("card failed");
        }
        return placeCard();
      }),
      {
        async execute<T>(
          tasks: ReadonlyArray<() => Promise<T>>,
          options?: IQueueOptions,
        ): Promise<PromiseSettledResult<T>[]> {
          calls.push("queue");
          assert.deepEqual(options, { concurrency: 3, delayMs: 150 });
          const results: PromiseSettledResult<T>[] = [];

          for (let index = 0; index < tasks.length; index += 1) {
            if (index === tasks.length - 1) {
              now += 5 * 60 * 1000 + 1;
            }
            const settled = await Promise.allSettled([tasks[index]()]);
            results.push(settled[0]);
          }

          return results;
        },
      },
      harness.closeAdapter(),
    );

    const result = await pipeline.execute(
      harness.cookies,
      coordinates(),
      places,
    );

    assert.deepEqual(result.skipped, {
      unavailable: 1,
      noItems: 1,
      budget: 1,
      failed: 1,
    });
    assert.deepEqual(result.places.slice(1), [
      noItems,
      unavailable,
      failed,
      budget,
    ]);
    assert.equal(result.places[0].rating, 4.8);
    assert.equal(result.places[0].deliveryInfo?.minimalOrderCost, 500);
    assert.deepEqual(calls, ["queue"]);
    assert.deepEqual(harness.calls, [
      "browser",
      "cookies",
      "close",
    ]);
    assert.deepEqual(harness.closedBrowsers, [harness.browser]);
  } finally {
    Date.now = originalNow;
  }
});

test("EnrichmentPipeline закрывает браузер и пробрасывает ошибку очереди", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("queue failed");

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async () => unexpected("card")),
    {
      execute: async () => {
        harness.calls.push("queue");
        throw error;
      },
    },
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, coordinates(), [searchPlace()]),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("EnrichmentPipeline закрывает браузер и пробрасывает ошибку установки кук", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("cookies failed");

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter({
      execute: async () => {
        harness.calls.push("cookies");
        throw error;
      },
    }),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async () => unexpected("card")),
    { execute: async () => unexpected("queue") },
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, coordinates(), [searchPlace()]),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser", "cookies", "close"]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("EnrichmentPipeline применяет карточку при пустом меню и сохраняет исходные позиции", async () => {
  const harness = createPipelineBrowserHarness();
  const card = placeCard();
  const originalNutrition = nutrition();
  const place = searchPlace({
    brandSlug: "brand",
    slug: "place",
    items: [
      searchItem({
        publicId: "public-1",
        menuItemId: 5,
        weightGrams: 100,
        categoryNames: ["Исходная"],
        nutrition: originalNutrition,
      }),
    ],
  });
  const queue = createQueueTool(harness.calls);

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter(),
    harness.cookiesAdapter(),
    menuAdapter(async (page, slug) => {
      harness.calls.push("menu");
      assert.equal(page, harness.authorizedPage);
      assert.equal(slug, "place");
      return [];
    }),
    placeCardAdapter(async (page, slug) => {
      harness.calls.push("card");
      assert.equal(page, harness.authorizedPage);
      assert.equal(slug, "brand");
      return card;
    }),
    queue.tool,
    harness.closeAdapter(),
  );

  const result = await pipeline.execute(harness.cookies, coordinates(), [
    place,
  ]);

  assert.deepEqual(result.skipped, {
    unavailable: 0,
    noItems: 0,
    budget: 0,
    failed: 0,
  });
  assert.equal(result.places[0].deliveryInfo, card.delivery);
  assert.equal(result.places[0].rating, 4.8);
  assert.equal(result.places[0].ratingCount, 120);
  assert.deepEqual(result.places[0].items, place.items);
  assert.deepEqual(harness.calls, [
    "browser",
    "cookies",
    "queue",
    "card",
    "menu",
    "close",
  ]);
  assert.deepEqual(harness.closedBrowsers, [harness.browser]);
});

test("EnrichmentPipeline не закрывает браузер, если он не был создан", async () => {
  const harness = createPipelineBrowserHarness();
  const error = new Error("browser failed");

  const pipeline = new EnrichmentPipeline(
    harness.browserAdapter({
      execute: async () => {
        harness.calls.push("browser");
        throw error;
      },
    }),
    harness.cookiesAdapter(),
    menuAdapter(async () => unexpected("menu")),
    placeCardAdapter(async () => unexpected("card")),
    { execute: async () => unexpected("queue") },
    harness.closeAdapter(),
  );

  await assert.rejects(
    () => pipeline.execute(harness.cookies, coordinates(), [searchPlace()]),
    (received: unknown) => received === error,
  );
  assert.deepEqual(harness.calls, ["browser"]);
  assert.deepEqual(harness.closedBrowsers, []);
});
