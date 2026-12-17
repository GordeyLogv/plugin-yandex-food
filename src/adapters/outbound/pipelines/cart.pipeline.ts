import { inject, injectable } from "inversify";
import type { Cookie } from "playwright";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  ICartPipeline,
  IYandexFoodCartAdapter,
  IYandexFoodCartInput,
  IYandexFoodCartResult,
} from "../../../common/interfaces";

import { TOKENS } from "../../../di/tokens.js";

@injectable()
export class CartPipeline implements ICartPipeline {
  constructor(
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.YandexFoodCartAdapter)
    private readonly cartAdapter: IYandexFoodCartAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(
    cookies: Cookie[],
    input: IYandexFoodCartInput,
  ): Promise<IYandexFoodCartResult> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      const { page: authorizedPage } =
        await this.browserCookiesAdapter.execute(browser, page, cookies);

      return await this.cartAdapter.execute(authorizedPage, input);
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }
}
