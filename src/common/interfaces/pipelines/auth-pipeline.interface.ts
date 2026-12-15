import type { IYandexFoodAuthState } from "../tools";

export interface IAuthPipeline {
  execute(): Promise<IYandexFoodAuthState>;
}
