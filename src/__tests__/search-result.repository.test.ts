import assert from "node:assert/strict";
import { test } from "node:test";

import { SearchResultRepository } from "../adapters/outbound/repositories";
import {
  OfferSelectionStrategyEnum,
  SessionProvider,
} from "../common/enums";
import type {
  IDatabase,
  IOrderRecord,
  ISearchCompactOffer,
  ISearchCompactResult,
  ISelectedOffer,
} from "../common/interfaces";
import { openRepositoryDatabase } from "./repository-db.fixtures.js";

interface ICompactOfferOverrides {
  place?: Partial<ISearchCompactOffer["place"]>;
  item?: Partial<ISearchCompactOffer["item"]>;
  metrics?: Partial<ISearchCompactOffer["metrics"]>;
}

interface ISelectedOfferOverrides {
  place?: Partial<ISelectedOffer["place"]>;
  item?: Partial<ISelectedOffer["item"]>;
  metrics?: Partial<ISelectedOffer["metrics"]>;
  score?: Partial<ISelectedOffer["score"]>;
}

function compactOffer(
  overrides: ICompactOfferOverrides = {},
): ISearchCompactOffer {
  const base: ISearchCompactOffer = {
    place: {
      title: "Заведение",
      business: null,
      url: null,
      rating: null,
      ratingCount: null,
      delivery: null,
      serviceFee: null,
    },
    item: {
      title: "Блюдо",
      weightGrams: null,
      categoryNames: [],
      nutrition: null,
    },
    metrics: {
      totalPrice: 300,
      deliveryNote: "Доставка",
      valueLabel: null,
    },
  };

  return {
    place: { ...base.place, ...overrides.place },
    item: { ...base.item, ...overrides.item },
    metrics: { ...base.metrics, ...overrides.metrics },
  };
}

function selectedOffer(
  overrides: ISelectedOfferOverrides = {},
): ISelectedOffer {
  const base: ISelectedOffer = {
    place: {
      slug: "place-slug",
      brandSlug: null,
      title: "Заведение",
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
    },
    item: {
      id: "item-1",
      publicId: "public-1",
      title: "Блюдо",
      price: "300 ₽",
      priceValue: 300,
      oldPrice: null,
      oldPriceValue: null,
      priceDiscount: null,
      weight: null,
      weightGrams: null,
      categoryNames: [],
      pictureUrl: null,
      nutrition: null,
      menuItemId: null,
    },
    metrics: {
      price: 300,
      oldPrice: null,
      discountPercent: 0,
      totalPrice: 300,
      deliveryCost: 0,
      weightGrams: null,
      proteins100: null,
      calories100: null,
      proteinsPortion: null,
      caloriesPortion: null,
      deliveryMinutes: null,
      rating: null,
      ratingCount: null,
    },
    score: { base: 0 },
  };

  return {
    place: { ...base.place, ...overrides.place },
    item: { ...base.item, ...overrides.item },
    metrics: { ...base.metrics, ...overrides.metrics },
    score: { ...base.score, ...overrides.score },
  };
}

function compactResult(
  overrides: Partial<ISearchCompactResult> = {},
): ISearchCompactResult {
  return {
    query: "запрос",
    address: "адрес",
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

function orderRecord(overrides: Partial<IOrderRecord> = {}): IOrderRecord {
  return {
    orderNumber: "ORDER-1",
    placedAt: "2026-01-01T00:00:00.000Z",
    totalPrice: 500,
    currencySign: "₽",
    deliveryAddress: "Адрес",
    placeSlug: "place-slug",
    placeTitle: "Заведение",
    ...overrides,
  };
}

function failOnSql(
  database: IDatabase,
  predicate: (sql: string) => boolean,
): IDatabase {
  return {
    exec(sql: string): void {
      database.exec(sql);
    },
    prepare(sql: string) {
      const statement = database.prepare(sql);
      if (!predicate(sql)) {
        return statement;
      }
      return new Proxy(statement, {
        get(target, property) {
          if (property === "run") {
            return (): never => {
              throw new Error(`Искусственная ошибка SQL: ${sql}`);
            };
          }
          const value = Reflect.get(target, property, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    },
  };
}

test("SearchResultRepository.create сохраняет поиск и все связанные данные", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const result = compactResult({
      query: "острое",
      address: "Москва, Тверская, 1",
      strategy: OfferSelectionStrategyEnum.ProteinValue,
      offers: [
        compactOffer({
          place: {
            title: "Место 1",
            business: "ООО 1",
            url: "https://place-1",
            rating: 4.7,
            ratingCount: 42,
            delivery: "40 мин",
            serviceFee: "20 ₽",
          },
          item: {
            title: "Бургер 1",
            weightGrams: 320,
            categoryNames: ["", "Бургеры", "Хиты", "Бургеры"],
            nutrition: {
              per100g: {
                calories: 250,
                proteins: 10,
                fats: 12,
                carbohydrates: 25,
              },
              isEstimated: true,
            },
          },
          metrics: {
            totalPrice: 550,
            deliveryNote: "доставка 50 ₽",
            valueLabel: "Лучший белок",
          },
        }),
        compactOffer({
          place: {
            title: "Место 2",
            business: null,
            url: null,
            rating: null,
            ratingCount: null,
            delivery: null,
            serviceFee: null,
          },
          item: {
            title: "Салат 2",
            weightGrams: null,
            categoryNames: [],
            nutrition: null,
          },
          metrics: {
            totalPrice: 300,
            deliveryNote: "самовывоз",
            valueLabel: null,
          },
        }),
      ],
    });
    const offers = [
      selectedOffer({
        place: { slug: "slug-one" },
        item: {
          id: "item-one",
          publicId: "pub-one",
          menuItemId: 101,
        },
        metrics: { price: 500 },
      }),
      selectedOffer({
        place: { slug: "slug-two" },
        item: {
          id: "",
          publicId: null,
          menuItemId: null,
        },
        metrics: { price: 300 },
      }),
    ];
    const coordinates = { latitude: 55.7558, longitude: 37.6173 };

    const searchId = await repository.create(
      SessionProvider.YandexFood,
      result,
      offers,
      coordinates,
    );
    assert.ok(searchId > 0);

    const searchRow = database
      .prepare(
        `SELECT provider, query, address, strategy, latitude, longitude,
                created_at AS createdAt, updated_at AS updatedAt
         FROM search_results WHERE id = ?;`,
      )
      .get(searchId) as {
      provider: string;
      query: string;
      address: string;
      strategy: string;
      latitude: number;
      longitude: number;
      createdAt: string;
      updatedAt: string;
    };
    assert.equal(searchRow.provider, SessionProvider.YandexFood);
    assert.equal(searchRow.query, "острое");
    assert.equal(searchRow.address, "Москва, Тверская, 1");
    assert.equal(searchRow.strategy, OfferSelectionStrategyEnum.ProteinValue);
    assert.equal(searchRow.latitude, 55.7558);
    assert.equal(searchRow.longitude, 37.6173);
    assert.equal(searchRow.createdAt, searchRow.updatedAt);
    assert.ok(!Number.isNaN(Date.parse(searchRow.createdAt)));

    const offerRows = database
      .prepare(
        `SELECT search_id AS searchId, position, status,
                updated_at AS updatedAt, selected_at AS selectedAt,
                in_cart_at AS inCartAt, order_number AS orderNumber
         FROM search_offers WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId) as Array<{
      searchId: number;
      position: number;
      status: string;
      updatedAt: string;
      selectedAt: string | null;
      inCartAt: string | null;
      orderNumber: string | null;
    }>;
    assert.equal(offerRows.length, 2);
    for (let index = 0; index < offerRows.length; index += 1) {
      const row = offerRows[index];
      assert.equal(row.searchId, searchId);
      assert.equal(row.position, index + 1);
      assert.equal(row.status, "offered");
      assert.equal(row.selectedAt, null);
      assert.equal(row.inCartAt, null);
      assert.equal(row.orderNumber, null);
      assert.ok(!Number.isNaN(Date.parse(row.updatedAt)));
    }

    const placeRows = database
      .prepare(
        `SELECT search_id AS searchId, position, slug, title, business, url,
                rating, rating_count AS ratingCount, delivery, service_fee AS serviceFee
         FROM search_offer_places WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(placeRows, [
      {
        searchId,
        position: 1,
        slug: "slug-one",
        title: "Место 1",
        business: "ООО 1",
        url: "https://place-1",
        rating: 4.7,
        ratingCount: 42,
        delivery: "40 мин",
        serviceFee: "20 ₽",
      },
      {
        searchId,
        position: 2,
        slug: "slug-two",
        title: "Место 2",
        business: null,
        url: null,
        rating: null,
        ratingCount: null,
        delivery: null,
        serviceFee: null,
      },
    ]);

    const itemRows = database
      .prepare(
        `SELECT search_id AS searchId, position, item_id AS itemId,
                public_id AS publicId, menu_item_id AS menuItemId, title, price,
                weight_grams AS weightGrams, primary_category AS primaryCategory
         FROM search_offer_items WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(itemRows, [
      {
        searchId,
        position: 1,
        itemId: "item-one",
        publicId: "pub-one",
        menuItemId: 101,
        title: "Бургер 1",
        price: 500,
        weightGrams: 320,
        primaryCategory: "Бургеры",
      },
      {
        searchId,
        position: 2,
        itemId: null,
        publicId: null,
        menuItemId: null,
        title: "Салат 2",
        price: 300,
        weightGrams: null,
        primaryCategory: null,
      },
    ]);

    const nutritionRows = database
      .prepare(
        `SELECT search_id AS searchId, position, calories, proteins, fats,
                carbohydrates, is_estimated AS isEstimated
         FROM search_offer_nutrition WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(nutritionRows, [
      {
        searchId,
        position: 1,
        calories: 250,
        proteins: 10,
        fats: 12,
        carbohydrates: 25,
        isEstimated: 1,
      },
    ]);

    const categoryRows = database
      .prepare(
        `SELECT position, name FROM search_offer_categories
         WHERE search_id = ? ORDER BY position, name;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(categoryRows, [
      { position: 1, name: "Бургеры" },
      { position: 1, name: "Хиты" },
    ]);

    const metricRows = database
      .prepare(
        `SELECT search_id AS searchId, position, total_price AS totalPrice,
                delivery_note AS deliveryNote, value_label AS valueLabel
         FROM search_offer_metrics WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(metricRows, [
      {
        searchId,
        position: 1,
        totalPrice: 550,
        deliveryNote: "доставка 50 ₽",
        valueLabel: "Лучший белок",
      },
      {
        searchId,
        position: 2,
        totalPrice: 300,
        deliveryNote: "самовывоз",
        valueLabel: null,
      },
    ]);

    const ordersCount = database
      .prepare("SELECT COUNT(*) AS count FROM orders;")
      .get() as { count: number };
    assert.equal(ordersCount.count, 0);
  } finally {
    close();
  }
});

test("SearchResultRepository.create допускает пустой список офферов", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({ offers: [] }),
      [],
      { latitude: 55.75, longitude: 37.61 },
    );

    assert.ok(searchId > 0);
    const counts = database
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM search_results) AS results,
           (SELECT COUNT(*) FROM search_offers) AS offers;`,
      )
      .get();
    assert.deepEqual({ ...counts }, { results: 1, offers: 0 });
  } finally {
    close();
  }
});

test("SearchResultRepository.create проверяет количество офферов без частичной записи", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const coordinates = { latitude: 55.75, longitude: 37.61 };
    const message =
      "Количество офферов в результате поиска и в отборе не совпадает или превышает пять.";

    const sixCompactOffers = Array.from({ length: 6 }, (_, index) =>
      compactOffer({ item: { title: `Блюдо ${index + 1}` } }),
    );
    const sixSelectedOffers = Array.from({ length: 6 }, () => selectedOffer());

    await assert.rejects(
      () =>
        repository.create(
          SessionProvider.YandexFood,
          compactResult({ offers: sixCompactOffers }),
          sixSelectedOffers,
          coordinates,
        ),
      { message },
    );

    await assert.rejects(
      () =>
        repository.create(
          SessionProvider.YandexFood,
          compactResult({ offers: [compactOffer()] }),
          [],
          coordinates,
        ),
      { message },
    );

    const count = database
      .prepare("SELECT COUNT(*) AS count FROM search_results;")
      .get() as { count: number };
    assert.equal(count.count, 0);
  } finally {
    close();
  }
});

test("SearchResultRepository.create откатывает все вставки при ошибке внутри транзакции", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const failingDatabase = failOnSql(database, (sql) =>
      sql.includes("INSERT INTO search_offer_metrics"),
    );
    const repository = new SearchResultRepository(failingDatabase);

    await assert.rejects(() =>
      repository.create(
        SessionProvider.YandexFood,
        compactResult({ offers: [compactOffer()] }),
        [selectedOffer()],
        { latitude: 55.75, longitude: 37.61 },
      ),
    );

    const counts = database
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM search_results) AS results,
           (SELECT COUNT(*) FROM search_offers) AS offers,
           (SELECT COUNT(*) FROM search_offer_places) AS places,
           (SELECT COUNT(*) FROM search_offer_items) AS items,
           (SELECT COUNT(*) FROM search_offer_nutrition) AS nutrition,
           (SELECT COUNT(*) FROM search_offer_categories) AS categories,
           (SELECT COUNT(*) FROM search_offer_metrics) AS metrics;`,
      )
      .get();
    assert.deepEqual(
      { ...counts },
      {
        results: 0,
        offers: 0,
        places: 0,
        items: 0,
        nutrition: 0,
        categories: 0,
        metrics: 0,
      },
    );
  } finally {
    close();
  }
});

test("SearchResultRepository.updateStatus переводит только selected в in_cart", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({ offers: [compactOffer()] }),
      [selectedOffer()],
      { latitude: 55.75, longitude: 37.61 },
    );
    const oldTimestamp = "2000-01-01T00:00:00.000Z";
    database
      .prepare("UPDATE search_results SET updated_at = ? WHERE id = ?;")
      .run(oldTimestamp, searchId);

    await assert.rejects(() => repository.updateStatus(searchId, 2, "in_cart"), {
      message: `Оффер с позицией "2" в поиске "${searchId}" не найден: обновлять нечего.`,
    });
    await assert.rejects(
      () => repository.updateStatus(searchId, 1, "selected"),
      {
        message:
          "Недопустимый переход статуса оффера: updateStatus поддерживает только selected → in_cart.",
      },
    );
    await assert.rejects(() => repository.updateStatus(searchId, 1, "in_cart"), {
      message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 1): offered → in_cart.`,
    });

    const unchangedOffer = database
      .prepare(
        `SELECT status, updated_at AS updatedAt FROM search_offers
         WHERE search_id = ? AND position = 1;`,
      )
      .get(searchId) as { status: string; updatedAt: string };
    const unchangedSearch = database
      .prepare("SELECT updated_at AS updatedAt FROM search_results WHERE id = ?;")
      .get(searchId) as { updatedAt: string };
    assert.equal(unchangedOffer.status, "offered");
    assert.equal(unchangedSearch.updatedAt, oldTimestamp);

    await repository.selectOffer(searchId, 1);
    await repository.updateStatus(searchId, 1, "in_cart");

    const firstUpdate = database
      .prepare(
        `SELECT status, updated_at AS updatedAt, in_cart_at AS inCartAt
         FROM search_offers WHERE search_id = ? AND position = 1;`,
      )
      .get(searchId) as {
      status: string;
      updatedAt: string;
      inCartAt: string | null;
    };
    const updatedSearch = database
      .prepare("SELECT updated_at AS updatedAt FROM search_results WHERE id = ?;")
      .get(searchId) as { updatedAt: string };
    assert.equal(firstUpdate.status, "in_cart");
    assert.ok(firstUpdate.inCartAt !== null);
    assert.ok(!Number.isNaN(Date.parse(firstUpdate.inCartAt)));
    assert.ok(!Number.isNaN(Date.parse(firstUpdate.updatedAt)));
    assert.notEqual(updatedSearch.updatedAt, oldTimestamp);

    const fixedInCartAt = "2001-01-01T00:00:00.000Z";
    database
      .prepare(
        `UPDATE search_offers SET in_cart_at = ?
         WHERE search_id = ? AND position = 1;`,
      )
      .run(fixedInCartAt, searchId);

    await assert.rejects(() => repository.updateStatus(searchId, 1, "in_cart"), {
      message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 1): in_cart → in_cart.`,
    });
    await assert.rejects(
      () => repository.updateStatus(searchId, 1, "selected"),
      {
        message:
          "Недопустимый переход статуса оффера: updateStatus поддерживает только selected → in_cart.",
      },
    );

    const repeated = database
      .prepare(
        `SELECT status, in_cart_at AS inCartAt FROM search_offers
         WHERE search_id = ? AND position = 1;`,
      )
      .get(searchId) as { status: string; inCartAt: string | null };
    assert.equal(repeated.status, "in_cart");
    assert.equal(repeated.inCartAt, fixedInCartAt);
  } finally {
    close();
  }
});

test("SearchResultRepository.selectOffer переключает выбор и откатывается при отсутствии цели", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({ offers: [compactOffer(), compactOffer()] }),
      [selectedOffer(), selectedOffer()],
      { latitude: 55.75, longitude: 37.61 },
    );
    const oldTimestamp = "2000-01-01T00:00:00.000Z";
    database
      .prepare("UPDATE search_results SET updated_at = ? WHERE id = ?;")
      .run(oldTimestamp, searchId);

    await repository.selectOffer(searchId, 1);

    const afterFirst = (
      database
        .prepare(
          `SELECT position, status, selected_at AS selectedAt
           FROM search_offers WHERE search_id = ? ORDER BY position;`,
        )
        .all(searchId) as Array<{
        position: number;
        status: string;
        selectedAt: string | null;
      }>
    ).map((row) => ({ ...row }));
    assert.deepEqual(afterFirst, [
      { position: 1, status: "selected", selectedAt: afterFirst[0].selectedAt },
      { position: 2, status: "offered", selectedAt: null },
    ]);
    assert.ok(afterFirst[0].selectedAt !== null);
    assert.ok(!Number.isNaN(Date.parse(afterFirst[0].selectedAt)));
    const searchAfterFirst = database
      .prepare("SELECT updated_at AS updatedAt FROM search_results WHERE id = ?;")
      .get(searchId) as { updatedAt: string };
    assert.notEqual(searchAfterFirst.updatedAt, oldTimestamp);

    await repository.selectOffer(searchId, 2);

    const afterSecond = (
      database
        .prepare(
          `SELECT position, status, selected_at AS selectedAt
           FROM search_offers WHERE search_id = ? ORDER BY position;`,
        )
        .all(searchId) as Array<{
        position: number;
        status: string;
        selectedAt: string | null;
      }>
    ).map((row) => ({ ...row }));
    assert.deepEqual(afterSecond, [
      { position: 1, status: "offered", selectedAt: null },
      { position: 2, status: "selected", selectedAt: afterSecond[1].selectedAt },
    ]);
    assert.ok(afterSecond[1].selectedAt !== null);
    const selectedAt = afterSecond[1].selectedAt;

    await assert.rejects(
      () => repository.selectOffer(searchId, 3),
      {
        message: `Оффер с позицией "3" в поиске "${searchId}" не найден: обновлять нечего.`,
      },
    );

    const afterFailure = (
      database
        .prepare(
          `SELECT position, status, selected_at AS selectedAt
           FROM search_offers WHERE search_id = ? ORDER BY position;`,
        )
        .all(searchId) as Array<{
        position: number;
        status: string;
        selectedAt: string | null;
      }>
    ).map((row) => ({ ...row }));
    assert.deepEqual(afterFailure, [
      { position: 1, status: "offered", selectedAt: null },
      { position: 2, status: "selected", selectedAt },
    ]);
  } finally {
    close();
  }
});

test("SearchResultRepository запрещает переходы из in_cart, ordered и canceled", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({
        offers: [
          compactOffer({ item: { title: "Блюдо 1" } }),
          compactOffer({ item: { title: "Блюдо 2" } }),
          compactOffer({ item: { title: "Блюдо 3" } }),
          compactOffer({ item: { title: "Блюдо 4" } }),
        ],
      }),
      [
        selectedOffer({ item: { title: "Блюдо 1" } }),
        selectedOffer({ item: { title: "Блюдо 2" } }),
        selectedOffer({ item: { title: "Блюдо 3" } }),
        selectedOffer({ item: { title: "Блюдо 4" } }),
      ],
      { latitude: 55.75, longitude: 37.61 },
    );

    await repository.selectOffer(searchId, 1);
    await repository.updateStatus(searchId, 1, "in_cart");

    await assert.rejects(() => repository.selectOffer(searchId, 1), {
      message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 1): in_cart → selected.`,
    });

    await repository.selectOffer(searchId, 2);
    await repository.updateStatus(searchId, 2, "in_cart");
    await repository.saveOrderMatches([
      {
        searchId,
        position: 2,
        status: "ordered",
        order: orderRecord({ orderNumber: "ORDER-2" }),
      },
    ]);

    await assert.rejects(() => repository.selectOffer(searchId, 2), {
      message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 2): ordered → selected.`,
    });

    await repository.selectOffer(searchId, 3);
    await repository.updateStatus(searchId, 3, "in_cart");
    await repository.saveOrderMatches([
      {
        searchId,
        position: 3,
        status: "canceled",
        order: orderRecord({ orderNumber: "ORDER-3" }),
      },
    ]);

    await assert.rejects(() => repository.selectOffer(searchId, 3), {
      message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 3): canceled → selected.`,
    });

    await assert.rejects(
      () =>
        repository.saveOrderMatches([
          {
            searchId,
            position: 4,
            status: "ordered",
            order: orderRecord({ orderNumber: "ORDER-4" }),
          },
        ]),
      {
        message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 4): offered → ordered.`,
      },
    );

    const rows = database
      .prepare(
        `SELECT position, status, selected_at AS selectedAt,
                in_cart_at AS inCartAt, order_number AS orderNumber
         FROM search_offers WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(rows, [
      {
        position: 1,
        status: "in_cart",
        selectedAt: rows[0].selectedAt,
        inCartAt: rows[0].inCartAt,
        orderNumber: null,
      },
      {
        position: 2,
        status: "ordered",
        selectedAt: rows[1].selectedAt,
        inCartAt: rows[1].inCartAt,
        orderNumber: "ORDER-2",
      },
      {
        position: 3,
        status: "canceled",
        selectedAt: rows[2].selectedAt,
        inCartAt: rows[2].inCartAt,
        orderNumber: "ORDER-3",
      },
      {
        position: 4,
        status: "offered",
        selectedAt: null,
        inCartAt: null,
        orderNumber: null,
      },
    ]);
    assert.equal(
      (database.prepare("SELECT COUNT(*) AS count FROM orders;").get() as { count: number }).count,
      2,
    );

    const inCart = await repository.getInCartOffers();
    assert.deepEqual(
      inCart.map((offer) => [offer.searchId, offer.position]),
      [[searchId, 1]],
    );
  } finally {
    close();
  }
});

test("SearchResultRepository.getOfferForCart выбирает подходящий оффер и маппит поля", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({
        address: "Москва, Тверская, 1",
        offers: [
          compactOffer({
            place: { title: "Место 1", business: null },
            item: { title: "Блюдо 1" },
          }),
          compactOffer({
            place: { title: "Место 2", business: "ООО 2" },
            item: { title: "Блюдо 2" },
          }),
        ],
      }),
      [
        selectedOffer({
          place: { slug: "slug-1" },
          item: { id: "item-1", menuItemId: 101 },
        }),
        selectedOffer({
          place: { slug: "slug-2" },
          item: { id: "item-2", menuItemId: null },
        }),
      ],
      { latitude: 55.75, longitude: 37.61 },
    );

    assert.equal(await repository.getOfferForCart(999), null);
    assert.equal(await repository.getOfferForCart(searchId), null);

    await repository.selectOffer(searchId, 1);
    await repository.updateStatus(searchId, 1, "in_cart");
    await repository.selectOffer(searchId, 2);

    assert.deepEqual(await repository.getOfferForCart(searchId), {
      searchId,
      position: 2,
      status: "selected",
      placeSlug: "slug-2",
      placeBusiness: "ООО 2",
      menuItemId: null,
      itemTitle: "Блюдо 2",
      address: "Москва, Тверская, 1",
      coordinates: { latitude: 55.75, longitude: 37.61 },
    });

    await repository.updateStatus(searchId, 2, "in_cart");

    assert.deepEqual(await repository.getOfferForCart(searchId), {
      searchId,
      position: 1,
      status: "in_cart",
      placeSlug: "slug-1",
      placeBusiness: null,
      menuItemId: 101,
      itemTitle: "Блюдо 1",
      address: "Москва, Тверская, 1",
      coordinates: { latitude: 55.75, longitude: 37.61 },
    });

    database
      .prepare(
        "UPDATE search_results SET latitude = NULL, longitude = NULL WHERE id = ?;",
      )
      .run(searchId);

    assert.deepEqual(await repository.getOfferForCart(searchId), {
      searchId,
      position: 1,
      status: "in_cart",
      placeSlug: "slug-1",
      placeBusiness: null,
      menuItemId: 101,
      itemTitle: "Блюдо 1",
      address: "Москва, Тверская, 1",
      coordinates: null,
    });
  } finally {
    close();
  }
});

test("SearchResultRepository.getInCartOffers фильтрует, сортирует и вычисляет addedAt", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const coordinates = { latitude: 55.75, longitude: 37.61 };
    const firstSearchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({
        offers: [
          compactOffer({
            place: { title: "Место 1-1" },
            item: { title: "Блюдо 1-1" },
          }),
          compactOffer({
            place: { title: "Место 1-2" },
            item: { title: "Блюдо 1-2" },
          }),
          compactOffer({
            place: { title: "Место 1-3" },
            item: { title: "Блюдо 1-3" },
          }),
        ],
      }),
      [
        selectedOffer({ place: { slug: "slug-1-1" } }),
        selectedOffer({ place: { slug: "slug-1-2" } }),
        selectedOffer({ place: { slug: "slug-1-3" } }),
      ],
      coordinates,
    );
    const secondSearchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({
        offers: [
          compactOffer({
            place: { title: "Место 2-1" },
            item: { title: "Блюдо 2-1" },
          }),
        ],
      }),
      [selectedOffer({ place: { slug: "slug-2-1" } })],
      coordinates,
    );

    await repository.selectOffer(firstSearchId, 2);
    await repository.updateStatus(firstSearchId, 2, "in_cart");
    await repository.selectOffer(firstSearchId, 1);
    await repository.updateStatus(firstSearchId, 1, "in_cart");
    await repository.selectOffer(secondSearchId, 1);
    await repository.updateStatus(secondSearchId, 1, "in_cart");

    database
      .prepare(
        `UPDATE search_offers SET in_cart_at = ?
         WHERE search_id = ? AND position = 1;`,
      )
      .run("2001-01-01T00:00:00.000Z", firstSearchId);
    database
      .prepare(
        `UPDATE search_offers SET in_cart_at = NULL, updated_at = ?
         WHERE search_id = ? AND position = 2;`,
      )
      .run("2002-02-02T00:00:00.000Z", firstSearchId);
    database
      .prepare(
        `UPDATE search_offers SET in_cart_at = ?
         WHERE search_id = ? AND position = 1;`,
      )
      .run("2003-03-03T00:00:00.000Z", secondSearchId);

    assert.deepEqual(await repository.getInCartOffers(), [
      {
        searchId: firstSearchId,
        position: 1,
        placeSlug: "slug-1-1",
        placeTitle: "Место 1-1",
        itemTitle: "Блюдо 1-1",
        addedAt: "2001-01-01T00:00:00.000Z",
      },
      {
        searchId: firstSearchId,
        position: 2,
        placeSlug: "slug-1-2",
        placeTitle: "Место 1-2",
        itemTitle: "Блюдо 1-2",
        addedAt: "2002-02-02T00:00:00.000Z",
      },
      {
        searchId: secondSearchId,
        position: 1,
        placeSlug: "slug-2-1",
        placeTitle: "Место 2-1",
        itemTitle: "Блюдо 2-1",
        addedAt: "2003-03-03T00:00:00.000Z",
      },
    ]);
  } finally {
    close();
  }
});

test("SearchResultRepository.saveOrderMatches сохраняет заказы, матчи и обновляет их", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({ offers: [compactOffer(), compactOffer()] }),
      [selectedOffer(), selectedOffer()],
      { latitude: 55.75, longitude: 37.61 },
    );
    const oldTimestamp = "2000-01-01T00:00:00.000Z";
    database
      .prepare("UPDATE search_results SET updated_at = ? WHERE id = ?;")
      .run(oldTimestamp, searchId);
    await repository.selectOffer(searchId, 1);
    await repository.updateStatus(searchId, 1, "in_cart");
    await repository.selectOffer(searchId, 2);
    await repository.updateStatus(searchId, 2, "in_cart");

    await repository.saveOrderMatches([
      {
        searchId,
        position: 1,
        status: "ordered",
        order: orderRecord({
          orderNumber: "ORDER-1",
          placedAt: "2026-01-01T00:00:00.000Z",
          totalPrice: 900,
          currencySign: "USD",
          deliveryAddress: "Старый адрес",
          placeSlug: "old-slug",
          placeTitle: "Старое название",
        }),
      },
      {
        searchId,
        position: 2,
        status: "canceled",
        order: orderRecord({
          orderNumber: "ORDER-1",
          placedAt: "2026-01-02T00:00:00.000Z",
          totalPrice: 1000,
          currencySign: "₽",
          deliveryAddress: "Новый адрес",
          placeSlug: "new-slug",
          placeTitle: "Новое название",
        }),
      },
    ]);

    const orderRows = database
      .prepare(
        `SELECT order_number AS orderNumber, placed_at AS placedAt,
                total_price AS totalPrice, currency_sign AS currencySign,
                delivery_address AS deliveryAddress, place_slug AS placeSlug,
                place_title AS placeTitle
         FROM orders;`,
      )
      .all()
      .map((row) => ({ ...row }));
    assert.deepEqual(orderRows, [
      {
        orderNumber: "ORDER-1",
        placedAt: "2026-01-02T00:00:00.000Z",
        totalPrice: 1000,
        currencySign: "₽",
        deliveryAddress: "Новый адрес",
        placeSlug: "new-slug",
        placeTitle: "Новое название",
      },
    ]);

    const matchedOfferRows = database
      .prepare(
        `SELECT position, status, order_number AS orderNumber
         FROM search_offers WHERE search_id = ? ORDER BY position;`,
      )
      .all(searchId)
      .map((row) => ({ ...row }));
    assert.deepEqual(matchedOfferRows, [
      { position: 1, status: "ordered", orderNumber: "ORDER-1" },
      { position: 2, status: "canceled", orderNumber: "ORDER-1" },
    ]);
    const firstSearchUpdate = database
      .prepare("SELECT updated_at AS updatedAt FROM search_results WHERE id = ?;")
      .get(searchId) as { updatedAt: string };
    assert.notEqual(firstSearchUpdate.updatedAt, oldTimestamp);

    database
      .prepare("UPDATE search_results SET updated_at = ? WHERE id = ?;")
      .run(oldTimestamp, searchId);

    database
      .prepare("UPDATE search_results SET updated_at = ? WHERE id = ?;")
      .run(oldTimestamp, searchId);

    await assert.rejects(
      () =>
        repository.saveOrderMatches([
          {
            searchId,
            position: 1,
            status: "canceled",
            order: orderRecord({
              orderNumber: "ORDER-1",
              placedAt: "2026-02-02T00:00:00.000Z",
              totalPrice: 1200,
              currencySign: "EUR",
              deliveryAddress: null,
              placeSlug: null,
              placeTitle: "Обновлённое название",
            }),
          },
        ]),
      {
        message: `Недопустимый переход статуса оффера (поиск ${searchId}, позиция 1): ordered → canceled.`,
      },
    );

    const updatedOrders = database
      .prepare(
        `SELECT order_number AS orderNumber, placed_at AS placedAt,
                total_price AS totalPrice, currency_sign AS currencySign,
                delivery_address AS deliveryAddress, place_slug AS placeSlug,
                place_title AS placeTitle
         FROM orders;`,
      )
      .all()
      .map((row) => ({ ...row }));
    assert.deepEqual(updatedOrders, [
      {
        orderNumber: "ORDER-1",
        placedAt: "2026-01-02T00:00:00.000Z",
        totalPrice: 1000,
        currencySign: "₽",
        deliveryAddress: "Новый адрес",
        placeSlug: "new-slug",
        placeTitle: "Новое название",
      },
    ]);
    const updatedOffer = database
      .prepare(
        `SELECT status, order_number AS orderNumber FROM search_offers
         WHERE search_id = ? AND position = 1;`,
      )
      .get(searchId) as { status: string; orderNumber: string | null };
    assert.equal(updatedOffer.status, "ordered");
    assert.equal(updatedOffer.orderNumber, "ORDER-1");
    const secondSearchUpdate = database
      .prepare("SELECT updated_at AS updatedAt FROM search_results WHERE id = ?;")
      .get(searchId) as { updatedAt: string };
    assert.equal(secondSearchUpdate.updatedAt, oldTimestamp);
  } finally {
    close();
  }
});

test("SearchResultRepository.saveOrderMatches ничего не делает с пустым массивом", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);

    await repository.saveOrderMatches([]);

    const counts = database
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM orders) AS orders,
           (SELECT COUNT(*) FROM search_results) AS results,
           (SELECT COUNT(*) FROM search_offers) AS offers;`,
      )
      .get();
    assert.deepEqual({ ...counts }, { orders: 0, results: 0, offers: 0 });
  } finally {
    close();
  }
});

test("SearchResultRepository.saveOrderMatches откатывает заказ и матчи при отсутствии оффера", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const searchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({ offers: [compactOffer()] }),
      [selectedOffer()],
      { latitude: 55.75, longitude: 37.61 },
    );
    const oldTimestamp = "2000-01-01T00:00:00.000Z";
    await repository.selectOffer(searchId, 1);
    await repository.updateStatus(searchId, 1, "in_cart");
    database
      .prepare("UPDATE search_results SET updated_at = ? WHERE id = ?;")
      .run(oldTimestamp, searchId);
    database
      .prepare(
        `UPDATE search_offers SET updated_at = ?
         WHERE search_id = ? AND position = 1;`,
      )
      .run(oldTimestamp, searchId);

    await assert.rejects(
      () =>
        repository.saveOrderMatches([
          {
            searchId,
            position: 1,
            status: "ordered",
            order: orderRecord({ orderNumber: "ORDER-A" }),
          },
          {
            searchId,
            position: 2,
            status: "canceled",
            order: orderRecord({ orderNumber: "ORDER-B" }),
          },
        ]),
      {
        message: `Оффер с позицией "2" в поиске "${searchId}" не найден: обновлять нечего.`,
      },
    );

    const ordersCount = database
      .prepare("SELECT COUNT(*) AS count FROM orders;")
      .get() as { count: number };
    const offer = database
      .prepare(
        `SELECT status, order_number AS orderNumber, updated_at AS updatedAt
         FROM search_offers WHERE search_id = ? AND position = 1;`,
      )
      .get(searchId) as {
      status: string;
      orderNumber: string | null;
      updatedAt: string;
    };
    const search = database
      .prepare("SELECT updated_at AS updatedAt FROM search_results WHERE id = ?;")
      .get(searchId) as { updatedAt: string };
    assert.equal(ordersCount.count, 0);
    assert.equal(offer.status, "in_cart");
    assert.equal(offer.orderNumber, null);
    assert.equal(offer.updatedAt, oldTimestamp);
    assert.equal(search.updatedAt, oldTimestamp);
  } finally {
    close();
  }
});

test("SearchResultRepository.getProfileStatisticsData возвращает только связанные заказы и маппит поля", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SearchResultRepository(database);
    const coordinates = { latitude: 55.75, longitude: 37.61 };

    assert.deepEqual(await repository.getProfileStatisticsData(), []);

    const firstSearchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({
        strategy: OfferSelectionStrategyEnum.ProteinLight,
        offers: [
          compactOffer({
            place: { title: "Место A" },
            item: {
              title: "Блюдо A",
              weightGrams: 250,
              categoryNames: ["", "Основное", "Основное"],
              nutrition: {
                per100g: {
                  calories: 200,
                  proteins: 15,
                  fats: 8,
                  carbohydrates: 20,
                },
                isEstimated: true,
              },
            },
          }),
          compactOffer({
            place: { title: "Место B" },
            item: {
              title: "Блюдо B",
              weightGrams: null,
              categoryNames: [],
              nutrition: {
                per100g: {
                  calories: 100,
                  proteins: null,
                  fats: 5,
                  carbohydrates: null,
                },
                isEstimated: false,
              },
            },
          }),
          compactOffer({
            place: { title: "Место C" },
            item: { title: "Блюдо C" },
          }),
        ],
      }),
      [
        selectedOffer({ place: { slug: "slug-a" } }),
        selectedOffer({ place: { slug: "slug-b" } }),
        selectedOffer({ place: { slug: "slug-c" } }),
      ],
      coordinates,
    );
    const secondSearchId = await repository.create(
      SessionProvider.YandexFood,
      compactResult({
        strategy: OfferSelectionStrategyEnum.BestValue,
        offers: [
          compactOffer({
            place: { title: "Место D" },
            item: {
              title: "Блюдо D",
              weightGrams: 180,
              categoryNames: ["Салаты"],
              nutrition: null,
            },
          }),
        ],
      }),
      [selectedOffer({ place: { slug: "slug-d" } })],
      coordinates,
    );

    const firstOrder = orderRecord({
      orderNumber: "ORD-1",
      placedAt: "2026-01-03T10:00:00.000Z",
      totalPrice: 900,
      currencySign: "₽",
      deliveryAddress: "Адрес 1",
      placeSlug: "order-slug-1",
      placeTitle: "Заказ 1",
    });
    const secondOrder = orderRecord({
      orderNumber: "ORD-2",
      placedAt: "2026-01-01T10:00:00.000Z",
      totalPrice: null,
      currencySign: null,
      deliveryAddress: null,
      placeSlug: null,
      placeTitle: "Заказ 2",
    });

    await repository.selectOffer(firstSearchId, 1);
    await repository.updateStatus(firstSearchId, 1, "in_cart");
    await repository.selectOffer(firstSearchId, 2);
    await repository.updateStatus(firstSearchId, 2, "in_cart");
    await repository.selectOffer(secondSearchId, 1);
    await repository.updateStatus(secondSearchId, 1, "in_cart");

    await repository.saveOrderMatches([
      {
        searchId: firstSearchId,
        position: 1,
        status: "ordered",
        order: firstOrder,
      },
      {
        searchId: firstSearchId,
        position: 2,
        status: "canceled",
        order: firstOrder,
      },
      {
        searchId: secondSearchId,
        position: 1,
        status: "ordered",
        order: secondOrder,
      },
    ]);

    assert.deepEqual(await repository.getProfileStatisticsData(), [
      {
        status: "ordered",
        orderNumber: "ORD-2",
        placedAt: "2026-01-01T10:00:00.000Z",
        totalPrice: null,
        currencySign: null,
        deliveryAddress: null,
        strategy: OfferSelectionStrategyEnum.BestValue,
        placeSlug: "slug-d",
        placeTitle: "Место D",
        itemTitle: "Блюдо D",
        primaryCategory: "Салаты",
        weightGrams: 180,
        calories: null,
        proteins: null,
        fats: null,
        carbohydrates: null,
        isEstimated: null,
      },
      {
        status: "ordered",
        orderNumber: "ORD-1",
        placedAt: "2026-01-03T10:00:00.000Z",
        totalPrice: 900,
        currencySign: "₽",
        deliveryAddress: "Адрес 1",
        strategy: OfferSelectionStrategyEnum.ProteinLight,
        placeSlug: "slug-a",
        placeTitle: "Место A",
        itemTitle: "Блюдо A",
        primaryCategory: "Основное",
        weightGrams: 250,
        calories: 200,
        proteins: 15,
        fats: 8,
        carbohydrates: 20,
        isEstimated: true,
      },
      {
        status: "canceled",
        orderNumber: "ORD-1",
        placedAt: "2026-01-03T10:00:00.000Z",
        totalPrice: 900,
        currencySign: "₽",
        deliveryAddress: "Адрес 1",
        strategy: OfferSelectionStrategyEnum.ProteinLight,
        placeSlug: "slug-b",
        placeTitle: "Место B",
        itemTitle: "Блюдо B",
        primaryCategory: null,
        weightGrams: null,
        calories: 100,
        proteins: null,
        fats: 5,
        carbohydrates: null,
        isEstimated: false,
      },
    ]);
  } finally {
    close();
  }
});
