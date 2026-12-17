import type { ISearchInCartOffer } from "../../repositories";
import type { IYandexFoodOrder } from "../yandex-food-orders";

import type { IOrderMatch } from "./order-match.interface.js";

export interface IOrderMatchingTool {
  execute(
    candidates: ISearchInCartOffer[],
    orders: IYandexFoodOrder[],
  ): IOrderMatch[];
}
