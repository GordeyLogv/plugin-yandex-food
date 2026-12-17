import { inject, injectable } from "inversify";

import type {
  IDatabase,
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
           (search_id, position, item_id, public_id, menu_item_id, title, price, weight_grams)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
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
           o.updated_at AS addedAt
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
    const now = new Date().toISOString();

    this.database.exec("BEGIN IMMEDIATE");
    try {
      const changed = this.database
        .prepare(
          `UPDATE search_offers
           SET status = ?, updated_at = ?
           WHERE search_id = ? AND position = ?;`,
        )
        .run(status, now, searchId, position);
      if (Number(changed.changes) === 0) {
        throw new Error(
          `Оффер с позицией "${position}" в поиске "${searchId}" не найден: обновлять нечего.`,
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
      this.database
        .prepare(
          `UPDATE search_offers
           SET status = 'offered', updated_at = ?
           WHERE search_id = ? AND status = 'selected' AND position <> ?;`,
        )
        .run(now, searchId, position);

      const changed = this.database
        .prepare(
          `UPDATE search_offers
           SET status = 'selected', updated_at = ?
           WHERE search_id = ? AND position = ?;`,
        )
        .run(now, searchId, position);
      if (Number(changed.changes) === 0) {
        throw new Error(
          `Оффер с позицией "${position}" в поиске "${searchId}" не найден: обновлять нечего.`,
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
}
