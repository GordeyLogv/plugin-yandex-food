import type { Cookie } from "playwright";

import type {
  IYandexFoodCartInput,
  IYandexFoodCartResult,
} from "../tools/index.js";

export interface ICartPipeline {
  execute(
    cookies: Cookie[],
    input: IYandexFoodCartInput,
  ): Promise<IYandexFoodCartResult>;
}
