import type { SessionProvider } from "../../enums";

import type { IYandexFoodAuthState } from "../tools";

export interface IAuthService {
  ensureAuthenticated(provider: SessionProvider): Promise<IYandexFoodAuthState>;
}
