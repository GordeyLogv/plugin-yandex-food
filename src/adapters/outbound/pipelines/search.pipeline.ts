import { inject, injectable } from "inversify";
import type { Cookie, Page } from "playwright";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  ISearchPipeline,
  IYandexFoodAddressNormalizationAdapter,
  IYandexFoodAddressesAdapter,
  IYandexFoodNormalizedAddress,
  IYandexFoodSearchAdapter,
  IYandexFoodSearchResult,
} from "../../../common/interfaces";

import { TOKENS } from "../../../di/tokens.js";

@injectable()
export class SearchPipeline implements ISearchPipeline {
  constructor(
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.YandexFoodAddressesAdapter)
    private readonly addressesAdapter: IYandexFoodAddressesAdapter,
    @inject(TOKENS.YandexFoodAddressNormalizationAdapter)
    private readonly addressNormalizationAdapter: IYandexFoodAddressNormalizationAdapter,
    @inject(TOKENS.YandexFoodSearchAdapter)
    private readonly searchAdapter: IYandexFoodSearchAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(
    cookies: Cookie[],
    query: string,
    address?: string,
  ): Promise<IYandexFoodSearchResult> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      const { page: authorizedPage } =
        await this.browserCookiesAdapter.execute(browser, page, cookies);
      const resolved =
        address === undefined
          ? await this.resolveHomeAddress(authorizedPage)
          : await this.addressNormalizationAdapter.execute(
              authorizedPage,
              address,
            );
      const places = await this.searchAdapter.execute(
        authorizedPage,
        query,
        resolved.coordinates,
      );

      return {
        query,
        address: resolved.fullText,
        coordinates: resolved.coordinates,
        places,
      };
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }

  private async resolveHomeAddress(
    page: Page,
  ): Promise<IYandexFoodNormalizedAddress> {
    const addresses = await this.addressesAdapter.execute(page);
    const home = addresses.find((item) => item.typeId === 1);

    if (home === undefined) {
      throw new Error("В профиле нет домашнего адреса");
    }

    return home;
  }
}