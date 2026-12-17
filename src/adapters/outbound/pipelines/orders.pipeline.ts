import { inject, injectable } from "inversify";
import type { Cookie, Page } from "playwright";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  IOrdersPipeline,
  IYandexFoodOrder,
  IYandexFoodOrderListItem,
  IYandexFoodOrderDetailsAdapter,
  IYandexFoodOrdersAdapter,
} from "../../../common/interfaces";

import { TOKENS } from "../../../di/tokens.js";

@injectable()
export class OrdersPipeline implements IOrdersPipeline {
  constructor(
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.YandexFoodOrdersAdapter)
    private readonly ordersAdapter: IYandexFoodOrdersAdapter,
    @inject(TOKENS.YandexFoodOrderDetailsAdapter)
    private readonly orderDetailsAdapter: IYandexFoodOrderDetailsAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(cookies: Cookie[]): Promise<IYandexFoodOrder[]> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      const { page: authorizedPage } =
        await this.browserCookiesAdapter.execute(browser, page, cookies);

      const listItems = await this.fetchOrderList(authorizedPage);
      const orders: IYandexFoodOrder[] = [];

      for (const item of listItems) {
        const details = await this.orderDetailsAdapter.execute(
          authorizedPage,
          item.orderNumber,
        );

        orders.push({
          ...details,
          placeName: details.placeName ?? item.placeName,
          totalPrice: item.totalPrice,
          currencySign: item.currencySign,
        });
      }

      return orders;
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }

  private async fetchOrderList(
    page: Page,
  ): Promise<IYandexFoodOrderListItem[]> {
    const items: IYandexFoodOrderListItem[] = [];
    const seenCursors = new Set<string>();
    let cursor: string | undefined;

    while (true) {
      const result = await this.ordersAdapter.execute(page, cursor);

      items.push(...result.orders);

      if (!result.hasMore) {
        return items;
      }

      if (result.cursor === null || seenCursors.has(result.cursor)) {
        throw new Error("История заказов вернула некорректный курсор");
      }

      seenCursors.add(result.cursor);
      cursor = result.cursor;
    }
  }
}
