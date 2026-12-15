import type { OfferSelectionStrategyEnum } from "../../../enums";
import type { IYandexFoodSearchPlace } from "../yandex-food-search";

import type { IOfferSelectionResult } from "./offer-selection-result.interface.js";

export interface IOfferSelectionTool {
  execute(
    places: IYandexFoodSearchPlace[],
    strategy: OfferSelectionStrategyEnum,
    query: string,
  ): IOfferSelectionResult;
}
