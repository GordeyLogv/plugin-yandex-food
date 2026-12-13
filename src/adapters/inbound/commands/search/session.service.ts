import { inject, injectable } from "inversify";

import type {
  IBrowserAdapter,
  ICipherTool,
  ISessionRepository,
  ISessionService,
  IYandexFoodAuthAdapter,
  IYandexFoodAuthState,
  IYandexFoodSessionValidationAdapter,
} from "../../../../common/interfaces";

import { SessionProvider, SessionValidationStatus } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SessionService implements ISessionService {
  constructor(
    @inject(TOKENS.CipherTool) private readonly cipherTool: ICipherTool,
    @inject(TOKENS.SessionRepository) private readonly sessionRepository: ISessionRepository,
    @inject(TOKENS.BrowserAdapter) private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.YandexFoodAuthAdapter) private readonly authAdapter: IYandexFoodAuthAdapter,
    @inject(TOKENS.YandexFoodSessionValidationAdapter)
    private readonly sessionValidationAdapter: IYandexFoodSessionValidationAdapter,
  ) {}

  public async authenticate(provider: SessionProvider): Promise<IYandexFoodAuthState> {
    const { browser, page } = await this.browserAdapter.execute();
    const state = await this.authAdapter.execute(browser, page);
    await this.save(provider, state);

    return state;
  }

  public async ensureAuthenticated(provider: SessionProvider): Promise<IYandexFoodAuthState> {
    const state = await this.getState(provider);

    if (state !== null) {
      const { browser, page } = await this.browserAdapter.execute();
      const status = await this.sessionValidationAdapter.execute(browser, page, state);
      await this.sessionRepository.markChecked(provider, status);

      if (status === SessionValidationStatus.Active) {
        return state;
      }
    }

    return this.authenticate(provider);
  }

  public async save(provider: SessionProvider, state: IYandexFoodAuthState): Promise<void> {
    const stateEncrypted = await this.cipherTool.encrypt(JSON.stringify(state));
    const record = await this.sessionRepository.get(provider);
    await (record === null
      ? this.sessionRepository.create(provider, stateEncrypted)
      : this.sessionRepository.update(provider, stateEncrypted));
  }

  public async getState(provider: SessionProvider): Promise<IYandexFoodAuthState | null> {
    const record = await this.sessionRepository.get(provider);
    return record === null
      ? null
      : (JSON.parse(await this.cipherTool.decrypt(record.stateEncrypted)) as IYandexFoodAuthState);
  }
}
