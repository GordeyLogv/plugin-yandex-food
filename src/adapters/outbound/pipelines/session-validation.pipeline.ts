import { inject, injectable } from "inversify";
import type { Cookie } from "playwright";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  ISessionValidationPipeline,
  IYandexFoodSessionValidationAdapter,
} from "../../../common/interfaces";

import type { SessionValidationStatus } from "../../../common/enums";

import { TOKENS } from "../../../di/tokens.js";

@injectable()
export class SessionValidationPipeline implements ISessionValidationPipeline {
  constructor(
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.YandexFoodSessionValidationAdapter)
    private readonly sessionValidationAdapter: IYandexFoodSessionValidationAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(cookies: Cookie[]): Promise<SessionValidationStatus> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      const { page: authorizedPage } =
        await this.browserCookiesAdapter.execute(browser, page, cookies);

      return await this.sessionValidationAdapter.execute(authorizedPage);
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }
}
