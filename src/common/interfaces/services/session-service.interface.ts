import type { SessionProvider } from "../../enums";

import type { IYandexFoodAuthState } from "../tools";

export interface ISessionService {
  authenticate(provider: SessionProvider): Promise<IYandexFoodAuthState>;
  ensureAuthenticated(provider: SessionProvider): Promise<IYandexFoodAuthState>;
  save(provider: SessionProvider, state: IYandexFoodAuthState): Promise<void>;
  getState(provider: SessionProvider): Promise<IYandexFoodAuthState | null>;
}
