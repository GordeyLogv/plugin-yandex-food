import { inject, injectable } from "inversify";

import type {
  IDatabase,
  IOrderMatchRecord,
  IProfileStatisticsRow,
  ISearchCartOffer,
  ISearchCompactResult,
  ISearchInCartOffer,
  ISearchResultRepository,
  ISelectedOffer,
  IYandexFoodCoordinates,
  SearchOfferStatus,
} from "../../../../common/interfaces";
import type { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

interface ISearchCartOfferRow {
  searchId: number;
  position: number;
  status: SearchOfferStatus;
  placeSlug: string;
  placeBusiness: string | null;
  menuItemId: number | null;
  itemTitle: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

interface ISearchInCartOfferRow {
  searchId: number;
  position: number;
  placeSlug: string;
  placeTitle: string;
  itemTitle: string;
  addedAt: string;
}

interface IProfileStatisticsRowRaw {
  status: "ordered" | "canceled";
  orderNumber: string;
  placedAt: string;
  totalPrice: number | null;
  currencySign: string | null;
  deliveryAddress: string | null;
  strategy: string;
  placeSlug: string;
  placeTitle: string;
  itemTitle: string;
  primaryCategory: string | null;
  weightGrams: number | null;
  calories: number | null;
  proteins: number | null;
  fats: number | null;
  carbohydrates: number | null;
  isEstimated: number | null;
}

@injectable()
export class SearchResultRepository implements ISearchResultRepository {
  constructor(
    @inject(TOKENS.Database) private readonly database: IDatabase,
  ) {}

  public async create(
    provider: SessionProvider,
    result: ISearchCompactResult,
    offers: ISelectedOffer[],
    coordinates: IYandexFoodCoordinates,
  ): Promise<number> {
    if (result.offers.length !== offers.length || offers.length > 5) {
      throw new Error(
        "Количество офферов в результате поиска и в отборе не совпадает или превышает пять.",
      );
    }

    const now = new Date().toISOString();

    this.database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = this.database
        .prepare(
          `INSERT INTO search_results
             (provider, query, address, strategy, latitude, longitude, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        )
        .run(
          provider,
          result.query,
          result.address,
          result.strategy,
          coordinates.latitude,
          coordinates.longitude,
          now,
          now,
        );
      const searchId = Number(inserted.lastInsertRowid);

      const insertOffer = this.database.prepare(
        `INSERT INTO search_offers (search_id, position, status, updated_at)
         VALUES (?, ?, 'offered', ?);`,
      );
      const insertPlace = this.database.prepare(
        `INSERT INTO search_offer_places
           (search_id, position, slug, title, business, url, rating, rating_count, delivery, service_fee)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      );
      const insertItem = this.database.prepare(
        `INSERT INTO search_offer_items
           (search_id, position, item_id, public_id, menu_item_id, title, price, weight_grams, primary_category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      );
      const insertNutrition = this.database.prepare(
        `INSERT INTO search_offer_nutrition
           (search_id, position, calories, proteins, fats, carbohydrates, is_estimated)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
      );
      const insertCategory = this.database.prepare(
        `INSERT INTO search_offer_categories (search_id, position, name)
         VALUES (?, ?, ?);`,
      );
      const insertMetrics = this.database.prepare(
        `INSERT INTO search_offer_metrics
           (search_id, position, total_price, delivery_note, value_label)
         VALUES (?, ?, ?, ?, ?);`,
      );

      for (let index = 0; index < offers.length; index += 1) {
        const position = index + 1;
        const compactOffer = result.offers[index];
        const offer = offers[index];
        const primaryCategory =
          compactOffer.item.categoryNames.find((name) => name !== "") ?? null;

        insertOffer.run(searchId, position, now);
        insertPlace.run(
          searchId,
          position,
          offer.place.slug,
          compactOffer.place.title,
          compactOffer.place.business ?? null,
          compactOffer.place.url ?? null,
          compactOffer.place.rating ?? null,
          compactOffer.place.ratingCount ?? null,
          compactOffer.place.delivery ?? null,
          compactOffer.place.serviceFee ?? null,
        );
        insertItem.run(
          searchId,
          position,
          offer.item.id === "" ? null : offer.item.id,
          offer.item.publicId ?? null,
          offer.item.menuItemId,
          compactOffer.item.title,
          offer.metrics.price,
          compactOffer.item.weightGrams ?? null,
          primaryCategory,
        );

        if (compactOffer.item.nutrition !== null) {
          insertNutrition.run(
            searchId,
            position,
            compactOffer.item.nutrition.per100g.calories ?? null,
            compactOffer.item.nutrition.per100g.proteins ?? null,
            compactOffer.item.nutrition.per100g.fats ?? null,
            compactOffer.item.nutrition.per100g.carbohydrates ?? null,
            compactOffer.item.nutrition.isEstimated ? 1 : 0,
          );
        }

        const categories = new Set(
          compactOffer.item.categoryNames.filter((name) => name !== ""),
        );
        for (const name of categories) {
          insertCategory.run(searchId, position, name);
        }

        insertMetrics.run(
          searchId,
          position,
          compactOffer.metrics.totalPrice,
          compactOffer.metrics.deliveryNote,
          compactOffer.metrics.valueLabel ?? null,
        );
      }

      this.database.exec("COMMIT");

      return searchId;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  public async getOfferForCart(
    searchId: number,
  ): Promise<ISearchCartOffer | null> {
    const row = this.database
      .prepare(
        `SELECT
           o.search_id AS searchId,
           o.position AS position,
           o.status AS status,
           p.slug AS placeSlug,
           p.business AS placeBusiness,
           i.menu_item_id AS menuItemId,
           i.title AS itemTitle,
           r.address AS address,
           r.latitude AS latitude,
           r.longitude AS longitude
         FROM search_offers o
         JOIN search_offer_places p
           ON p.search_id = o.search_id AND p.position = o.position
         JOIN search_offer_items i
           ON i.search_id = o.search_id AND i.position = o.position
         JOIN search_results r ON r.id = o.search_id
         WHERE o.search_id = ? AND o.status IN ('selected', 'in_cart')
         ORDER BY CASE o.status WHEN 'selected' THEN 0 ELSE 1 END, o.position
         LIMIT 1;`,
      )
      .get(searchId) as ISearchCartOfferRow | undefined;

    if (row === undefined) {
      return null;
    }

    return {
      searchId: row.searchId,
      position: row.position,
      status: row.status,
      placeSlug: row.placeSlug,
      placeBusiness: row.placeBusiness,
      menuItemId: row.menuItemId,
      itemTitle: row.itemTitle,
      address: row.address,
      coordinates:
        row.latitude === null || row.longitude === null
          ? null
          : { latitude: row.latitude, longitude: row.longitude },
    };
  }

  public async getInCartOffers(): Promise<ISearchInCartOffer[]> {
    const rows = this.database
      .prepare(
        `SELECT
           o.search_id AS searchId,
           o.position AS position,
           p.slug AS placeSlug,
           p.title AS placeTitle,
           i.title AS itemTitle,
           COALESCE(o.in_cart_at, o.updated_at) AS addedAt
         FROM search_offers o
         JOIN search_offer_places p
           ON p.search_id = o.search_id AND p.position = o.position
         JOIN search_offer_items i
           ON i.search_id = o.search_id AND i.position = o.position
         WHERE o.status = 'in_cart'
         ORDER BY o.search_id, o.position;`,
      )
      .all() as unknown as ISearchInCartOfferRow[];

    return rows.map((row) => ({
      searchId: row.searchId,
      position: row.position,
      placeSlug: row.placeSlug,
      placeTitle: row.placeTitle,
      itemTitle: row.itemTitle,
      addedAt: row.addedAt,
    }));
  }

  public async updateStatus(
    searchId: number,
    position: number,
    status: SearchOfferStatus,
  ): Promise<void> {
    if (status !== "in_cart") {
      throw new Error(
        "Недопустимый переход статуса оффера: updateStatus поддерживает только selected → in_cart.",
      );
    }

    const now = new Date().toISOString();

    this.database.exec("BEGIN IMMEDIATE");
    try {
      const current = this.database
        .prepare(
          `SELECT status FROM search_offers
           WHERE search_id = ? AND position = ?;`,
        )
        .get(searchId, position) as { status: SearchOfferStatus } | undefined;

      if (current === undefined) {
        throw new Error(
          `Оффер с позицией "${position}" в поиске "${searchId}" не найден: обновлять нечего.`,
        );
      }

      if (current.status !== "selected") {
        throw new Error(
          `Недопустимый переход статуса оффера (поиск ${searchId}, позиция ${position}): ${current.status} → in_cart.`,
        );
      }

      const changed = this.database
        .prepare(
          `UPDATE search_offers
           SET status = 'in_cart',
               updated_at = ?,
               in_cart_at = COALESCE(in_cart_at, ?),
               order_number = NULL
           WHERE search_id = ? AND position = ? AND status = 'selected';`,
        )
        .run(now, now, searchId, position);
      if (Number(changed.changes) === 0) {
        throw new Error(
          `Недопустимый переход статуса оффера (поиск ${searchId}, позиция ${position}): selected → in_cart.`,
        );
      }

      this.database
        .prepare(
          `UPDATE search_results
           SET updated_at = ?
           WHERE id = ?;`,
        )
        .run(now, searchId);

      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  public async selectOffer(searchId: number, position: number): Promise<void> {
    const now = new Date().toISOString();

    this.database.exec("BEGIN IMMEDIATE");
    try {
      const current = this.database
        .prepare(
          `SELECT status FROM search_offers
           WHERE search_id = ? AND position = ?;`,
        )
        .get(searchId, position) as { status: SearchOfferStatus } | undefined;

      if (current === undefined) {
        throw new Error(
          `Оффер с позицией "${position}" в поиске "${searchId}" не найден: обновлять нечего.`,
        );
      }

      if (current.status !== "offered" && current.status !== "selected") {
        throw new Error(
          `Недопустимый переход статуса оффера (поиск ${searchId}, позиция ${position}): ${current.status} → selected.`,
        );
      }

      this.database
        .prepare(
          `UPDATE search_offers
           SET status = 'offered',
               selected_at = NULL,
               in_cart_at = NULL,
               order_number = NULL,
               updated_at = ?
           WHERE search_id = ? AND status = 'selected' AND position <> ?;`,
        )
        .run(now, searchId, position);

      const changed = this.database
        .prepare(
          `UPDATE search_offers
           SET status = 'selected',
               selected_at = ?,
               in_cart_at = NULL,
               order_number = NULL,
               updated_at = ?
           WHERE search_id = ? AND position = ? AND status IN ('offered', 'selected');`,
        )
        .run(now, now, searchId, position);
      if (Number(changed.changes) === 0) {
        throw new Error(
          `Недопустимый переход статуса оффера (поиск ${searchId}, позиция ${position}): ${current.status} → selected.`,
        );
      }

      this.database
        .prepare(
          `UPDATE search_results
           SET updated_at = ?
           WHERE id = ?;`,
        )
        .run(now, searchId);

      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  public async saveOrderMatches(
    matches: IOrderMatchRecord[],
  ): Promise<void> {
    if (matches.length === 0) {
      return;
    }

    const now = new Date().toISOString();

    this.database.exec("BEGIN IMMEDIATE");
    try {
      const selectStatus = this.database.prepare(
        `SELECT status FROM search_offers
         WHERE search_id = ? AND position = ?;`,
      );

      for (const match of matches) {
        const current = selectStatus.get(
          match.searchId,
          match.position,
        ) as { status: SearchOfferStatus } | undefined;

        if (current === undefined) {
          throw new Error(
            `Оффер с позицией "${match.position}" в поиске "${match.searchId}" не найден: обновлять нечего.`,
          );
        }

        if (current.status !== "in_cart") {
          throw new Error(
            `Недопустимый переход статуса оффера (поиск ${match.searchId}, позиция ${match.position}): ${current.status} → ${match.status}.`,
          );
        }
      }

      const uniqueOrders = new Map<string, IOrderMatchRecord["order"]>();

      for (const match of matches) {
        uniqueOrders.set(match.order.orderNumber, match.order);
      }

      const upsertOrder = this.database.prepare(
        `INSERT INTO orders
           (order_number, placed_at, total_price, currency_sign, delivery_address, place_slug, place_title)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(order_number) DO UPDATE SET
           placed_at = excluded.placed_at,
           total_price = excluded.total_price,
           currency_sign = excluded.currency_sign,
           delivery_address = excluded.delivery_address,
           place_slug = excluded.place_slug,
           place_title = excluded.place_title;`,
      );

      for (const order of uniqueOrders.values()) {
        upsertOrder.run(
          order.orderNumber,
          order.placedAt,
          order.totalPrice,
          order.currencySign,
          order.deliveryAddress,
          order.placeSlug,
          order.placeTitle,
        );
      }

      const updateOffer = this.database.prepare(
        `UPDATE search_offers
         SET status = ?, order_number = ?, updated_at = ?
         WHERE search_id = ? AND position = ? AND status = 'in_cart';`,
      );

      for (const match of matches) {
        const changed = updateOffer.run(
          match.status,
          match.order.orderNumber,
          now,
          match.searchId,
          match.position,
        );

        if (Number(changed.changes) === 0) {
          throw new Error(
            `Недопустимый переход статуса оффера (поиск ${match.searchId}, позиция ${match.position}): in_cart → ${match.status}.`,
          );
        }
      }

      const updateSearch = this.database.prepare(
        `UPDATE search_results
         SET updated_at = ?
         WHERE id = ?;`,
      );

      for (const searchId of new Set(matches.map((match) => match.searchId))) {
        updateSearch.run(now, searchId);
      }

      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  public async getProfileStatisticsData(): Promise<IProfileStatisticsRow[]> {
    const rows = this.database
      .prepare(
        `SELECT
           o.status AS status,
           o.order_number AS orderNumber,
           ord.placed_at AS placedAt,
           ord.total_price AS totalPrice,
           ord.currency_sign AS currencySign,
           ord.delivery_address AS deliveryAddress,
           sr.strategy AS strategy,
           p.slug AS placeSlug,
           p.title AS placeTitle,
           i.title AS itemTitle,
           i.primary_category AS primaryCategory,
           i.weight_grams AS weightGrams,
           n.calories AS calories,
           n.proteins AS proteins,
           n.fats AS fats,
           n.carbohydrates AS carbohydrates,
           n.is_estimated AS isEstimated
         FROM search_offers o
         JOIN orders ord ON ord.order_number = o.order_number
         JOIN search_results sr ON sr.id = o.search_id
         JOIN search_offer_places p
           ON p.search_id = o.search_id AND p.position = o.position
         JOIN search_offer_items i
           ON i.search_id = o.search_id AND i.position = o.position
         LEFT JOIN search_offer_nutrition n
           ON n.search_id = o.search_id AND n.position = o.position
         WHERE o.status IN ('ordered', 'canceled')
           AND o.order_number IS NOT NULL
         ORDER BY ord.placed_at ASC, o.search_id ASC, o.position ASC;`,
      )
      .all() as unknown as IProfileStatisticsRowRaw[];

    return rows.map((row) => ({
      ...row,
      isEstimated: row.isEstimated === null ? null : row.isEstimated === 1,
    }));
  }
}
