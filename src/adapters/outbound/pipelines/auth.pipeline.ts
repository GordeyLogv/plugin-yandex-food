import { inject, injectable } from "inversify";

import type {
  IAuthPipeline,
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IYandexFoodAuthAdapter,
  IYandexFoodAuthState,
} from "../../../common/interfaces";

import { TOKENS } from "../../../di/tokens.js";

@injectable()
export class AuthPipeline implements IAuthPipeline {
  constructor(
    @inject(TOKENS.BrowserVisibleAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.YandexFoodAuthAdapter)
    private readonly authAdapter: IYandexFoodAuthAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(): Promise<IYandexFoodAuthState> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      return await this.authAdapter.execute(page);
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }
}
