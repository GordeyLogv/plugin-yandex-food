import { inject, injectable } from "inversify";

import type {
  IAuthPipeline,
  IAuthService,
  ICipherTool,
  ISessionRepository,
  ISessionValidationPipeline,
  IYandexFoodAuthState,
} from "../../../../common/interfaces";

import {
  SessionProvider,
  SessionValidationStatus,
} from "../../../../common/enums";
import { CipherConfigurationError } from "../../../../common/tools/cipher";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class AuthService implements IAuthService {
  constructor(
    @inject(TOKENS.CipherTool) private readonly cipherTool: ICipherTool,
    @inject(TOKENS.SessionRepository)
    private readonly sessionRepository: ISessionRepository,
    @inject(TOKENS.AuthPipeline)
    private readonly authPipeline: IAuthPipeline,
    @inject(TOKENS.SessionValidationPipeline)
    private readonly sessionValidationPipeline: ISessionValidationPipeline,
  ) {}

  public async ensureAuthenticated(
    provider: SessionProvider,
  ): Promise<IYandexFoodAuthState> {
    const state = await this.getState(provider);

    if (state !== null) {
      const status = await this.sessionValidationPipeline.execute(
        state.cookies,
      );

      if (status === SessionValidationStatus.Unknown) {
        throw new Error(
          "Не удалось проверить сессию Яндекс Еды: сервис недоступен. Повторите попытку позже.",
        );
      }

      await this.sessionRepository.markChecked(provider, status);

      if (status === SessionValidationStatus.Active) {
        return state;
      }
    }

    return this.authenticate(provider);
  }

  private async authenticate(
    provider: SessionProvider,
  ): Promise<IYandexFoodAuthState> {
    const state = await this.authPipeline.execute();
    await this.save(provider, state);

    return state;
  }

  private async save(
    provider: SessionProvider,
    state: IYandexFoodAuthState,
  ): Promise<void> {
    const stateEncrypted = await this.cipherTool.encrypt(JSON.stringify(state));
    const record = await this.sessionRepository.get(provider);
    await (record === null
      ? this.sessionRepository.create(provider, stateEncrypted)
      : this.sessionRepository.update(provider, stateEncrypted));
  }

  private async getState(
    provider: SessionProvider,
  ): Promise<IYandexFoodAuthState | null> {
    const record = await this.sessionRepository.get(provider);
    if (record === null) {
      return null;
    }

    try {
      return JSON.parse(
        await this.cipherTool.decrypt(record.stateEncrypted),
      ) as IYandexFoodAuthState;
    } catch (error) {
      if (error instanceof CipherConfigurationError) {
        throw error;
      }

      await this.sessionRepository.delete(provider);
      return null;
    }
  }
}
