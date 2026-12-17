import { inject, injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IRetryTool,
  IYandexFoodCartAdapter,
  IYandexFoodCartInput,
  IYandexFoodCartResult,
} from "../../../../common/interfaces";

import { TOKENS } from "../../../../di/tokens.js";

// Корзина: добавление блюда.
// Маршрут и схема ответа: .agents/docs/network/cart.md
const CART_URL = "https://eda.yandex.ru/api/v1/cart";
const REQUEST_TIMEOUT_MS = 60_000;

interface ICartMutationResponse {
  item_id?: number;
  id?: number;
  cart?: {
    id?: string;
    total?: number;
  };
}

class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`Корзина Яндекс Еды вернула HTTP ${status}`);
    this.name = "HttpStatusError";
  }
}

@injectable()
export class YandexFoodCartAdapter implements IYandexFoodCartAdapter {
  constructor(
    @inject(TOKENS.RetryTool)
    private readonly retryTool: IRetryTool,
  ) {}

  public async execute(
    page: Page,
    input: IYandexFoodCartInput,
  ): Promise<IYandexFoodCartResult> {
    const payload = await this.retryTool.execute(
      () => this.requestCart(page, input),
      (error) => this.isRetryable(error),
    );

    return this.mapResponse(payload, input);
  }

  private async requestCart(
    page: Page,
    input: IYandexFoodCartInput,
  ): Promise<ICartMutationResponse> {
    const response = await page.request.post(CART_URL, {
      params: {
        longitude: input.coordinates.longitude,
        latitude: input.coordinates.latitude,
        screen: "menu",
        shippingType: "delivery",
        autoTranslate: "false",
        plus_subscription_toggle_state: "false",
        combo_subscription_toggle_state: "false",
        soft_multi: "true",
        is_delivery_without_address: "false",
      },
      data: {
        quantity: input.quantity,
        place_slug: input.placeSlug,
        place_business: input.placeBusiness,
        item_options: [],
        item_id: input.itemId,
      },
      timeout: REQUEST_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();

    if (status < 200 || status >= 300) {
      throw new HttpStatusError(status);
    }

    return (await response.json()) as ICartMutationResponse;
  }

  private isRetryable(error: unknown): boolean {
    return error instanceof HttpStatusError && error.status === 429;
  }

  private mapResponse(
    payload: ICartMutationResponse,
    input: IYandexFoodCartInput,
  ): IYandexFoodCartResult {
    const cartId = payload.cart?.id;
    const total = payload.cart?.total;

    if (
      typeof payload.item_id !== "number" ||
      typeof payload.id !== "number" ||
      typeof cartId !== "string" ||
      typeof total !== "number"
    ) {
      throw new Error(
        "Ответ корзины Яндекс Еды не содержит обязательных полей",
      );
    }

    return {
      cartId,
      positionId: payload.id,
      itemId: payload.item_id,
      quantity: input.quantity,
      total,
    };
  }
}
