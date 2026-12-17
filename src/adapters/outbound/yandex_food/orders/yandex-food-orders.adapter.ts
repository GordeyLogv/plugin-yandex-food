import { inject, injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IRetryTool,
  IYandexFoodOrderListItem,
  IYandexFoodOrdersAdapter,
  IYandexFoodOrdersPage,
} from "../../../../common/interfaces";

import { TOKENS } from "../../../../di/tokens.js";

// История заказов: список с курсорной пагинацией.
// Маршрут и схема ответа: .agents/docs/network/order-history.md
const ORDERS_URL = "https://eda.yandex.ru/eats/v1/orders-info/v1/orders";
const GOODS_ITEMS_LIMIT = 6;
const REQUEST_TIMEOUT_MS = 60_000;

interface IOrdersResponse {
  pagination_settings?: {
    cursor?: unknown;
    has_more?: unknown;
  };
  orders?: unknown;
}

interface IOrderListItemResponse {
  order_nr?: unknown;
  widgets?: {
    general?: {
      name?: unknown;
      cost_value?: unknown;
      currency?: {
        sign?: unknown;
      };
    };
  };
}

class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`История заказов Яндекс Еды вернула HTTP ${status}`);
    this.name = "HttpStatusError";
  }
}

@injectable()
export class YandexFoodOrdersAdapter implements IYandexFoodOrdersAdapter {
  constructor(
    @inject(TOKENS.RetryTool)
    private readonly retryTool: IRetryTool,
  ) {}

  public async execute(
    page: Page,
    cursor?: string,
  ): Promise<IYandexFoodOrdersPage> {
    const payload = await this.retryTool.execute(
      () => this.requestOrders(page, cursor),
      (error) => this.isRetryable(error),
    );

    return this.mapResponse(payload);
  }

  private async requestOrders(
    page: Page,
    cursor?: string,
  ): Promise<IOrdersResponse> {
    const response = await page.request.post(ORDERS_URL, {
      data: {
        goods_items_limit: GOODS_ITEMS_LIMIT,
        ...(cursor === undefined ? {} : { cursor }),
      },
      timeout: REQUEST_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();

    if (status < 200 || status >= 300) {
      throw new HttpStatusError(status);
    }

    return (await response.json()) as IOrdersResponse;
  }

  private isRetryable(error: unknown): boolean {
    return error instanceof HttpStatusError
      ? error.status === 429 || error.status >= 500
      : true;
  }

  private mapResponse(payload: IOrdersResponse): IYandexFoodOrdersPage {
    if (!Array.isArray(payload.orders)) {
      throw new Error("Ответ истории заказов не содержит списка заказов");
    }

    const orders = payload.orders.map((item) =>
      this.mapOrderListItem(item),
    );
    const cursor = payload.pagination_settings?.cursor;

    return {
      orders,
      cursor: typeof cursor === "string" && cursor !== "" ? cursor : null,
      hasMore: payload.pagination_settings?.has_more === true,
    };
  }

  private mapOrderListItem(item: unknown): IYandexFoodOrderListItem {
    if (typeof item !== "object" || item === null) {
      throw new Error("Элемент истории заказов имеет неверный формат");
    }

    const order = item as IOrderListItemResponse;
    const general = order.widgets?.general;
    const orderNumber = order.order_nr;
    const placeName = general?.name;

    if (typeof orderNumber !== "string" || typeof placeName !== "string") {
      throw new Error(
        "Элемент истории заказов не содержит обязательных полей",
      );
    }

    const currencySign = general?.currency?.sign;

    return {
      orderNumber,
      placeName,
      totalPrice: this.parseTotalPrice(general?.cost_value),
      currencySign: typeof currencySign === "string" ? currencySign : null,
    };
  }

  private parseTotalPrice(value: unknown): number | null {
    if (typeof value === "number") {
      return Number.isFinite(value) ? value : null;
    }

    if (typeof value !== "string" || value.trim() === "") {
      return null;
    }

    const parsed = Number.parseFloat(
      value.replace(/\s/g, "").replace(",", "."),
    );

    return Number.isFinite(parsed) ? parsed : null;
  }
}
