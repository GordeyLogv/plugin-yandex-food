import { inject, injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IRetryTool,
  IYandexFoodCoordinates,
  IYandexFoodDeliveryStep,
  IYandexFoodPlaceCard,
  IYandexFoodPlaceCardAdapter,
  IYandexFoodPlaceDelivery,
  IYandexFoodSmallOrderFee,
} from "../../../../common/interfaces";

import { TOKENS } from "../../../../di/tokens.js";

// Карточка заведения: тариф доставки, порог бесплатной доставки, промо и рейтинг.
// Маршрут и схема ответа: .agents/docs/network/search.md, delivery.md
const PLACE_URL = "https://eda.yandex.ru/eats/v1/eats-catalog/v2/brand/place";
const REQUEST_TIMEOUT_MS = 60_000;

interface IPlaceCardThresholdResponse {
  orderPrice?: { min?: number; max?: number | null };
  deliveryCost?: number;
}

interface IPlaceCardSmallOrderFeeResponse {
  amount?: string;
  threshold?: string;
}

interface IPlaceCardPlaceResponse {
  rating?: number;
  ratingCount?: number;
  minimalOrderPrice?: number;
  deliveryConditions?: string;
  deliveryThresholds?: IPlaceCardThresholdResponse[];
  small_order_fee?: IPlaceCardSmallOrderFeeResponse[];
  service_fee?: { amount?: string };
  promos?: { name?: string }[];
}

interface IPlaceCardDeliveryTimeResponse {
  min?: number;
  max?: number;
}

interface IPlaceCardResponse {
  payload?: {
    foundPlace?: {
      place?: IPlaceCardPlaceResponse;
      locationParams?: { deliveryTime?: IPlaceCardDeliveryTimeResponse };
    };
  };
}

class HttpStatusError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpStatusError";
  }
}

function isRetryable(error: unknown): boolean {
  return error instanceof HttpStatusError
    ? error.status === 429 || error.status >= 500
    : true;
}

@injectable()
export class YandexFoodPlaceCardAdapter implements IYandexFoodPlaceCardAdapter {
  constructor(
    @inject(TOKENS.RetryTool)
    private readonly retryTool: IRetryTool,
  ) {}

  public async execute(
    page: Page,
    brandSlug: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodPlaceCard | null> {
    return this.retryTool.execute(
      () => this.requestPlaceCard(page, brandSlug, coordinates),
      isRetryable,
    );
  }

  private async requestPlaceCard(
    page: Page,
    brandSlug: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodPlaceCard | null> {
    const response = await page.request.get(PLACE_URL, {
      params: {
        brand_slug: brandSlug,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      },
      timeout: REQUEST_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();

    if (status < 200 || status >= 300) {
      throw new HttpStatusError(
        status,
        `Карточка заведения Яндекс Еды вернула HTTP ${status}`,
      );
    }

    const payload = (await response.json()) as IPlaceCardResponse;
    const foundPlace = payload.payload?.foundPlace;
    const place = foundPlace?.place;

    return place === undefined
      ? null
      : {
          delivery: this.mapDelivery(
            place,
            foundPlace?.locationParams?.deliveryTime,
          ),
          rating: this.toNumber(place.rating),
          ratingCount: this.toNumber(place.ratingCount),
        };
  }

  private mapDelivery(
    place: IPlaceCardPlaceResponse,
    deliveryTime: IPlaceCardDeliveryTimeResponse | undefined,
  ): IYandexFoodPlaceDelivery {
    const steps = (place.deliveryThresholds ?? []).flatMap((threshold) => {
      const minOrderCost = this.toNumber(threshold.orderPrice?.min);
      const deliveryCost = this.toNumber(threshold.deliveryCost);

      return minOrderCost === null || deliveryCost === null
        ? []
        : [
            {
              minOrderCost,
              maxOrderCost: this.toNumber(threshold.orderPrice?.max),
              deliveryCost,
            },
          ];
    });

    return {
      minimalOrderCost: this.toNumber(place.minimalOrderPrice),
      freeDeliveryFrom: this.findFreeDeliveryFrom(steps),
      steps,
      smallOrderFee: this.mapSmallOrderFee(place.small_order_fee?.[0]),
      serviceFee: place.service_fee?.amount ?? null,
      deliveryMinutes: this.mapDeliveryMinutes(deliveryTime),
      conditionsText: place.deliveryConditions ?? null,
      promos:
        place.promos?.flatMap((promo) =>
          promo.name === undefined ? [] : [promo.name],
        ) ?? [],
    };
  }

  private findFreeDeliveryFrom(steps: IYandexFoodDeliveryStep[]): number | null {
    const freeSteps = steps.filter((step) => step.deliveryCost === 0);

    return freeSteps.length === 0
      ? null
      : Math.min(...freeSteps.map((step) => step.minOrderCost));
  }

  private mapSmallOrderFee(
    fee: IPlaceCardSmallOrderFeeResponse | undefined,
  ): IYandexFoodSmallOrderFee | null {
    const amount = this.toNumber(fee?.amount);
    const threshold = this.toNumber(fee?.threshold);

    return amount === null || threshold === null
      ? null
      : { amount, threshold };
  }

  private mapDeliveryMinutes(
    deliveryTime: IPlaceCardDeliveryTimeResponse | undefined,
  ): { min: number; max: number } | null {
    const min = this.toNumber(deliveryTime?.min);
    const max = this.toNumber(deliveryTime?.max);

    return min === null || max === null ? null : { min, max };
  }

  private toNumber(value: string | number | null | undefined): number | null {
    if (value === undefined || value === null) {
      return null;
    }

    const parsed = Number(
      typeof value === "string" ? value.replace(",", ".") : value,
    );

    return Number.isFinite(parsed) ? parsed : null;
  }
}
