import type { SessionProvider } from "../../enums";

import type { IYandexFoodAuthState } from "../tools";

export interface ISessionService {
  save(provider: SessionProvider, state: IYandexFoodAuthState): Promise<void>;
  getState(provider: SessionProvider): Promise<IYandexFoodAuthState | null>;
}
