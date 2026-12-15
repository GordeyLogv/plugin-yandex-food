import { injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IYandexFoodCoordinates,
  IYandexFoodSearchAdapter,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../../../../common/interfaces";

import { parseRubles, parseWeightGrams } from "../../../../common/helpers";

// Поиск: пагинация по pagination.context.
// Маршрут и схема ответа: .agents/docs/network/search.md
const SEARCH_URL =
  "https://eda.yandex.ru/eats/v1/full-text-search/v1/search";

interface ISearchItemResponse {
  id?: string | number;
  public_id?: string;
  title?: string;
  price?: string;
  decimal_price?: string | number;
  decimal_old_price?: string | number;
  price_discount_value?: string | number;
  weight?: string;
  gallery?: { url?: string }[];
}

interface ISearchPlaceResponse {
  slug?: string;
  brand?: { slug?: string };
  title?: string;
  business?: string;
  available?: boolean;
  available_to?: string;
  picture?: { url?: string };
  delivery?: { text?: string };
  price_category?: { title?: string };
  tags?: { title?: string }[];
  lower_meta?: { payload?: { text?: { value?: string } } }[];
  items?: ISearchItemResponse[];
  link?: { web?: string };
}

interface ISearchPlacesBlock {
  type?: string;
  payload?: Record<string, ISearchPlaceResponse | undefined>;
}

interface ISearchResponse {
  blocks?: ISearchPlacesBlock[];
  pagination?: { context?: string };
}

@injectable()
export class YandexFoodSearchAdapter implements IYandexFoodSearchAdapter {
  async execute(
    page: Page,
    query: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodSearchPlace[]> {
    return this.requestAllPages(page, query, coordinates);
  }

  private async requestAllPages(
    page: Page,
    query: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodSearchPlace[]> {
    const places: IYandexFoodSearchPlace[] = [];
    const seen = new Set<string>();
    let context: string | undefined;

    while (true) {
      const response = await page.request.post(SEARCH_URL, {
        data: {
          text: query,
          filters: [],
          location: {
            longitude: coordinates.longitude,
            latitude: coordinates.latitude,
          },
          ...(context === undefined ? {} : { pagination: { context } }),
        },
        failOnStatusCode: false,
      });
      const status = response.status();

      if (status < 200 || status >= 300) {
        throw new Error(`Поиск Яндекс Еды вернул HTTP ${status}`);
      }

      const payload = (await response.json()) as ISearchResponse;
      places.push(...this.extractPlaces(payload));

      const next = payload.pagination?.context;

      if (typeof next !== "string" || next === "" || seen.has(next)) {
        break;
      }

      seen.add(next);
      context = next;
    }

    return places;
  }

  private extractPlaces(payload: ISearchResponse): IYandexFoodSearchPlace[] {
    const block = payload.blocks?.find((item) => item.type === "places");

    if (block?.payload === undefined) {
      return [];
    }

    return Object.keys(block.payload)
      .filter((key) => /^\d+$/.test(key))
      .sort((left, right) => Number(left) - Number(right))
      .flatMap((key) => {
        const place = block.payload?.[key];

        return place === undefined || typeof place.slug !== "string"
          ? []
          : [this.mapPlace(place)];
      });
  }

  private mapPlace(place: ISearchPlaceResponse): IYandexFoodSearchPlace {
    return {
      slug: place.slug ?? "",
      brandSlug: place.brand?.slug ?? null,
      title: place.title ?? "",
      business: place.business ?? null,
      available: place.available === true,
      availableTo: place.available_to ?? null,
      url: this.mapUrl(place.link?.web),
      delivery: place.delivery?.text ?? null,
      priceCategory: place.price_category?.title ?? null,
      tags:
        place.tags?.flatMap((tag) =>
          tag.title === undefined ? [] : [tag.title],
        ) ?? [],
      lowerMeta:
        place.lower_meta?.flatMap((meta) => {
          const value = meta.payload?.text?.value;

          return value === undefined ? [] : [value];
        }) ?? [],
      pictureUrl: place.picture?.url ?? null,
      rating: null,
      ratingCount: null,
      deliveryInfo: null,
      items: place.items?.map((item) => this.mapItem(item)) ?? [],
    };
  }

  private mapItem(item: ISearchItemResponse): IYandexFoodSearchItem {
    return {
      id: String(item.id ?? ""),
      publicId: typeof item.public_id === "string" ? item.public_id : null,
      title: item.title ?? "",
      price: item.price ?? "",
      priceValue: parseRubles(item.decimal_price ?? item.price),
      oldPrice:
        item.decimal_old_price === undefined
          ? null
          : String(item.decimal_old_price),
      oldPriceValue: parseRubles(item.decimal_old_price),
      priceDiscount:
        item.price_discount_value === undefined
          ? null
          : String(item.price_discount_value),
      weight: item.weight ?? null,
      weightGrams: parseWeightGrams(item.weight),
      categoryNames: [],
      pictureUrl: item.gallery?.[0]?.url ?? null,
      nutrition: null,
    };
  }

  private mapUrl(web: string | undefined): string | null {
    if (web === undefined) {
      return null;
    }

    return web.startsWith("http") ? web : `https://eda.yandex.ru${web}`;
  }
}