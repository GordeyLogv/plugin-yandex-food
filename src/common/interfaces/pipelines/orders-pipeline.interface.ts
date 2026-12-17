import type { Cookie } from "playwright";

import type { IYandexFoodOrder } from "../tools/index.js";

export interface IOrdersPipeline {
  execute(cookies: Cookie[]): Promise<IYandexFoodOrder[]>;
}
