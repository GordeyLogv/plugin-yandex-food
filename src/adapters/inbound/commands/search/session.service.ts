import { inject, injectable } from "inversify";

import type {
  ICipherTool,
  ISessionRepository,
  ISessionService,
  IYandexFoodAuthState,
} from "../../../../common/interfaces";

import type { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SessionService implements ISessionService {
  constructor(
    @inject(TOKENS.CipherTool) private readonly cipherTool: ICipherTool,
    @inject(TOKENS.SessionRepository) private readonly sessionRepository: ISessionRepository,
  ) {}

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
