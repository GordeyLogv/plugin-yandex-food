import type { IYandexFoodAuthState } from "./yandex-food-auth-state.interface.js";

export interface IYandexFoodAuthTool {
  execute(): Promise<IYandexFoodAuthState>;
}
