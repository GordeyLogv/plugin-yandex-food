import type {
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../yandex-food-search";

import type { IOfferSelectionMetrics } from "./offer-selection-metrics.interface.js";
import type { IOfferSelectionScore } from "./offer-selection-score.interface.js";

export interface ISelectedOffer {
  place: Omit<IYandexFoodSearchPlace, "items">;
  item: IYandexFoodSearchItem;
  metrics: IOfferSelectionMetrics;
  score: IOfferSelectionScore;
  match: "relevant" | "weak";
  reasons: string[];
}
