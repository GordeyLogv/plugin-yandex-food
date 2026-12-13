import type { IYandexFoodAuthState } from "./yandex-food-auth-state.interface.js";

export interface IYandexFoodAuthAdapter {
  execute(): Promise<IYandexFoodAuthState>;
}
