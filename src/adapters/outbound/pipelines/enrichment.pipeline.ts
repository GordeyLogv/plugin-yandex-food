import { inject, injectable } from "inversify";
import type { Cookie, Page } from "playwright";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  IEnrichmentPipeline,
  IEnrichmentResult,
  IEnrichmentSkipped,
  IQueueTool,
  IYandexFoodCoordinates,
  IYandexFoodMenuAdapter,
  IYandexFoodMenuNutritionItem,
  IYandexFoodPlaceCardAdapter,
  IYandexFoodPlaceDelivery,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
  TEnrichmentSkipReason,
} from "../../../common/interfaces";

import { mapNutrition } from "../../../common/mappers";

import { TOKENS } from "../../../di/tokens.js";

const CONCURRENCY = 3;
const DELAY_MS = 150;
const BUDGET_MS = 5 * 60 * 1000;

interface IPlaceEnrichment {
  deliveryInfo: IYandexFoodPlaceDelivery | null;
  rating: number | null;
  ratingCount: number | null;
  nutritionByPublicId: Map<string, IYandexFoodMenuNutritionItem>;
}

function createSkipped(): IEnrichmentSkipped {
  return { unavailable: 0, noItems: 0, budget: 0, failed: 0 };
}

@injectable()
export class EnrichmentPipeline implements IEnrichmentPipeline {
  constructor(
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.YandexFoodMenuAdapter)
    private readonly menuAdapter: IYandexFoodMenuAdapter,
    @inject(TOKENS.YandexFoodPlaceCardAdapter)
    private readonly placeCardAdapter: IYandexFoodPlaceCardAdapter,
    @inject(TOKENS.QueueTool)
    private readonly queueTool: IQueueTool,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(
    cookies: Cookie[],
    coordinates: IYandexFoodCoordinates,
    places: IYandexFoodSearchPlace[],
  ): Promise<IEnrichmentResult> {
    if (places.length === 0) {
      return { places: [], skipped: createSkipped() };
    }

    const { browser, page } = await this.browserAdapter.execute();

    try {
      const { page: authorizedPage } =
        await this.browserCookiesAdapter.execute(browser, page, cookies);
      const deadline = Date.now() + BUDGET_MS;
      const tasks = places.map(
        (place) => () =>
          this.enrichPlace(authorizedPage, coordinates, place, deadline),
      );
      const results = await this.queueTool.execute(tasks, {
        concurrency: CONCURRENCY,
        delayMs: DELAY_MS,
      });

      if (results.every((result) => result.status === "rejected")) {
        throw new Error("Обогащение не удалось ни для одного заведения");
      }

      return this.mergeResults(places, results);
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }

  private mergeResults(
    places: IYandexFoodSearchPlace[],
    results: PromiseSettledResult<{
      enrichment: IPlaceEnrichment;
      skip: TEnrichmentSkipReason | null;
    }>[],
  ): IEnrichmentResult {
    const skipped = createSkipped();
    const merged = results.map((result, index) => {
      if (result.status === "rejected") {
        skipped.failed += 1;

        return places[index];
      }

      if (result.value.skip !== null) {
        const skipKey =
          result.value.skip === "no-items" ? "noItems" : result.value.skip;

        skipped[skipKey] += 1;

        return places[index];
      }

      return this.mergePlace(places[index], result.value.enrichment);
    });

    return { places: merged, skipped };
  }

  private async enrichPlace(
    page: Page,
    coordinates: IYandexFoodCoordinates,
    place: IYandexFoodSearchPlace,
    deadline: number,
  ): Promise<{
    enrichment: IPlaceEnrichment;
    skip: TEnrichmentSkipReason | null;
  }> {
    if (Date.now() > deadline) {
      return this.skipWith("budget");
    }

    if (place.items.length === 0) {
      return this.skipWith("no-items");
    }

    if (!place.available) {
      return this.skipWith("unavailable");
    }

    return {
      enrichment: await this.fetchPlaceData(page, coordinates, place),
      skip: null,
    };
  }

  private skipWith(reason: TEnrichmentSkipReason): {
    enrichment: IPlaceEnrichment;
    skip: TEnrichmentSkipReason;
  } {
    return { enrichment: this.emptyEnrichment(), skip: reason };
  }

  private async fetchPlaceData(
    page: Page,
    coordinates: IYandexFoodCoordinates,
    place: IYandexFoodSearchPlace,
  ): Promise<IPlaceEnrichment> {
    const wantedPublicIds = new Set(
      place.items.flatMap((item) =>
        item.publicId === null ? [] : [item.publicId],
      ),
    );
    const cardAttempt =
      place.brandSlug === null
        ? null
        : this.placeCardAdapter.execute(page, place.brandSlug, coordinates);
    const menuAttempt =
      place.slug === ""
        ? null
        : this.menuAdapter.execute(page, place.slug, coordinates);
    const [cardResult, menuResult] = await Promise.allSettled([
      cardAttempt ?? Promise.resolve(null),
      menuAttempt ?? Promise.resolve([]),
    ]);
    const attempted = (cardAttempt === null ? 0 : 1) + (menuAttempt === null ? 0 : 1);
    const failed =
      (cardAttempt !== null && cardResult.status === "rejected" ? 1 : 0) +
      (menuAttempt !== null && menuResult.status === "rejected" ? 1 : 0);

    if (failed > 0) {
      throw cardResult.status === "rejected"
        ? cardResult.reason
        : (menuResult as PromiseRejectedResult).reason;
    }

    const card = cardResult.status === "fulfilled" ? cardResult.value : null;
    const menu =
      menuResult.status === "fulfilled" ? menuResult.value : [];
    const nutritionByPublicId = new Map<string, IYandexFoodMenuNutritionItem>();

    for (const item of menu) {
      if (item.publicId !== null && wantedPublicIds.has(item.publicId)) {
        const existing = nutritionByPublicId.get(item.publicId);

        nutritionByPublicId.set(
          item.publicId,
          existing === undefined
            ? item
            : {
                ...existing,
                categoryNames: [
                  ...new Set([...existing.categoryNames, ...item.categoryNames]),
                ],
              },
        );
      }
    }

    return {
      deliveryInfo: card?.delivery ?? null,
      rating: card?.rating ?? null,
      ratingCount: card?.ratingCount ?? null,
      nutritionByPublicId,
    };
  }

  private mergePlace(
    place: IYandexFoodSearchPlace,
    enrichment: IPlaceEnrichment,
  ): IYandexFoodSearchPlace {
    return {
      ...place,
      deliveryInfo: enrichment.deliveryInfo ?? place.deliveryInfo,
      rating: enrichment.rating ?? place.rating,
      ratingCount: enrichment.ratingCount ?? place.ratingCount,
      items: place.items.map((item) =>
        this.mergeItem(item, enrichment.nutritionByPublicId),
      ),
    };
  }

  private mergeItem(
    item: IYandexFoodSearchItem,
    nutritionByPublicId: Map<string, IYandexFoodMenuNutritionItem>,
  ): IYandexFoodSearchItem {
    const nutritionItem =
      item.publicId === null
        ? undefined
        : nutritionByPublicId.get(item.publicId);

    return {
      ...item,
      menuItemId: nutritionItem?.menuItemId ?? item.menuItemId,
      weightGrams: nutritionItem?.weightGrams ?? item.weightGrams,
      categoryNames: nutritionItem?.categoryNames ?? item.categoryNames,
      nutrition:
        nutritionItem === undefined
          ? item.nutrition
          : mapNutrition(nutritionItem),
    };
  }

  private emptyEnrichment(): IPlaceEnrichment {
    return {
      deliveryInfo: null,
      rating: null,
      ratingCount: null,
      nutritionByPublicId: new Map(),
    };
  }
}
