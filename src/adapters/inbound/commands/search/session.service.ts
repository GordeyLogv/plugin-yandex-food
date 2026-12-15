import { inject, injectable } from "inversify";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  ICipherTool,
  ISessionRepository,
  ISessionService,
  IYandexFoodAuthAdapter,
  IYandexFoodAuthState,
  IYandexFoodSessionValidationAdapter,
} from "../../../../common/interfaces";

import {
  SessionProvider,
  SessionValidationStatus,
} from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SessionService implements ISessionService {
  constructor(
    @inject(TOKENS.CipherTool) private readonly cipherTool: ICipherTool,
    @inject(TOKENS.SessionRepository)
    private readonly sessionRepository: ISessionRepository,
    @inject(TOKENS.BrowserVisibleAdapter)
    private readonly browserVisibleAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserHeadlessAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
    @inject(TOKENS.YandexFoodAuthAdapter)
    private readonly authAdapter: IYandexFoodAuthAdapter,
    @inject(TOKENS.YandexFoodSessionValidationAdapter)
    private readonly sessionValidationAdapter: IYandexFoodSessionValidationAdapter,
  ) {}

  public async authenticate(
    provider: SessionProvider,
  ): Promise<IYandexFoodAuthState> {
    const { browser, page } = await this.browserVisibleAdapter.execute();

    try {
      const state = await this.authAdapter.execute(page);
      await this.save(provider, state);

      return state;
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }

  public async ensureAuthenticated(
    provider: SessionProvider,
  ): Promise<IYandexFoodAuthState> {
    const state = await this.getState(provider);

    if (state !== null) {
      const { browser, page } = await this.browserHeadlessAdapter.execute();

      try {
        const { page: authorizedPage } =
          await this.browserCookiesAdapter.execute(
            browser,
            page,
            state.cookies,
          );
        const status =
          await this.sessionValidationAdapter.execute(authorizedPage);
        await this.sessionRepository.markChecked(provider, status);

        if (status === SessionValidationStatus.Active) {
          return state;
        }
      } finally {
        await this.browserCloseAdapter.execute(browser);
      }
    }

    return this.authenticate(provider);
  }

  public async save(
    provider: SessionProvider,
    state: IYandexFoodAuthState,
  ): Promise<void> {
    const stateEncrypted = await this.cipherTool.encrypt(JSON.stringify(state));
    const record = await this.sessionRepository.get(provider);
    await (record === null
      ? this.sessionRepository.create(provider, stateEncrypted)
      : this.sessionRepository.update(provider, stateEncrypted));
  }

  public async getState(
    provider: SessionProvider,
  ): Promise<IYandexFoodAuthState | null> {
    const record = await this.sessionRepository.get(provider);
    return record === null
      ? null
      : (JSON.parse(
          await this.cipherTool.decrypt(record.stateEncrypted),
        ) as IYandexFoodAuthState);
  }
}
