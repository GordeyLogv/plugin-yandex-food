import { inject, injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IRetryTool,
  IYandexFoodOrderDetails,
  IYandexFoodOrderDetailsAdapter,
  IYandexFoodOrderItem,
} from "../../../../common/interfaces";

import { TOKENS } from "../../../../di/tokens.js";

// История заказов: карточка заказа с составом.
// Маршрут и схема ответа: .agents/docs/network/order-history.md
const ORDER_DETAILS_URL =
  "https://eda.yandex.ru/eats/v1/orders-info/v1/desktop/order-details";
const REQUEST_TIMEOUT_MS = 60_000;

interface IOrderDetailsResponse {
  order?: {
    order_nr?: unknown;
    header?: {
      created_at?: unknown;
    };
    main_section?: {
      payload?: {
        title?: unknown;
        buttons?: unknown;
      };
    };
    sections?: unknown;
  };
}

interface IActionButtonResponse {
  action?: {
    type?: unknown;
    payload?: {
      place?: {
        slug?: unknown;
        name?: unknown;
      };
    };
  };
}

interface ISectionResponse {
  type?: unknown;
  payload?: {
    blocks?: unknown;
  };
}

interface IBlockResponse {
  type?: unknown;
  payload?: {
    rows?: unknown;
  };
}

interface IProductRowResponse {
  payload?: {
    product?: {
      name?: {
        value?: unknown;
      };
    };
  };
}

class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`Карточка заказа Яндекс Еды вернула HTTP ${status}`);
    this.name = "HttpStatusError";
  }
}

@injectable()
export class YandexFoodOrderDetailsAdapter
  implements IYandexFoodOrderDetailsAdapter
{
  constructor(
    @inject(TOKENS.RetryTool)
    private readonly retryTool: IRetryTool,
  ) {}

  public async execute(
    page: Page,
    orderNumber: string,
  ): Promise<IYandexFoodOrderDetails> {
    const payload = await this.retryTool.execute(
      () => this.requestOrderDetails(page, orderNumber),
      (error) => this.isRetryable(error),
    );

    return this.mapResponse(payload, orderNumber);
  }

  private async requestOrderDetails(
    page: Page,
    orderNumber: string,
  ): Promise<IOrderDetailsResponse> {
    const response = await page.request.post(ORDER_DETAILS_URL, {
      data: { order_nr: orderNumber },
      timeout: REQUEST_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();

    if (status < 200 || status >= 300) {
      throw new HttpStatusError(status);
    }

    return (await response.json()) as IOrderDetailsResponse;
  }

  private isRetryable(error: unknown): boolean {
    return error instanceof HttpStatusError
      ? error.status === 429 || error.status >= 500
      : true;
  }

  private mapResponse(
    payload: IOrderDetailsResponse,
    expectedOrderNumber: string,
  ): IYandexFoodOrderDetails {
    const order = payload.order;
    const orderNumber = order?.order_nr;
    const createdAtText = order?.header?.created_at;
    const statusText = order?.main_section?.payload?.title;

    if (
      typeof orderNumber !== "string" ||
      typeof createdAtText !== "string" ||
      typeof statusText !== "string"
    ) {
      throw new Error(
        "Карточка заказа не содержит обязательных полей",
      );
    }

    if (orderNumber !== expectedOrderNumber) {
      throw new Error(
        "Карточка заказа содержит номер, отличный от запрошенного",
      );
    }

    const place = this.extractPlace(order?.main_section?.payload?.buttons);

    return {
      orderNumber,
      placeName: place.name,
      placeSlug: place.slug,
      statusText,
      createdAtText,
      items: this.extractItems(order?.sections),
    };
  }

  private extractPlace(buttons: unknown): {
    slug: string | null;
    name: string | null;
  } {
    if (!Array.isArray(buttons)) {
      return { slug: null, name: null };
    }

    const repeatButton = buttons.find(
      (button): button is IActionButtonResponse =>
        typeof button === "object" &&
        button !== null &&
        (button as IActionButtonResponse).action?.type === "repeat_order",
    );
    const place = repeatButton?.action?.payload?.place;

    return {
      slug: typeof place?.slug === "string" ? place.slug : null,
      name: typeof place?.name === "string" ? place.name : null,
    };
  }

  private extractItems(sections: unknown): IYandexFoodOrderItem[] {
    if (!Array.isArray(sections)) {
      return [];
    }

    return sections
      .filter(
        (section): section is ISectionResponse =>
          typeof section === "object" &&
          section !== null &&
          (section as ISectionResponse).type === "products",
      )
      .flatMap((section) => {
        const blocks = section.payload?.blocks;

        return Array.isArray(blocks) ? blocks : [];
      })
      .filter(
        (block): block is IBlockResponse =>
          typeof block === "object" &&
          block !== null &&
          (block as IBlockResponse).type === "products_rows",
      )
      .flatMap((block) => {
        const rows = block.payload?.rows;

        return Array.isArray(rows) ? rows : [];
      })
      .flatMap((row) => {
        if (typeof row !== "object" || row === null) {
          throw new Error("Строка состава заказа имеет неверный формат");
        }

        const title = (row as IProductRowResponse).payload?.product?.name
          ?.value;

        if (typeof title !== "string") {
          throw new Error(
            "Позиция заказа не содержит названия блюда",
          );
        }

        return [{ title }];
      });
  }
}
