import type { OfferSelectionStrategyEnum } from "../../enums";

import type { ISearchCompactOffer } from "./search-compact-offer.interface.js";
import type { ISearchSummary } from "./search-summary.interface.js";

export interface ISearchCompactResult {
  query: string;
  address: string;
  strategy: OfferSelectionStrategyEnum;
  summary: ISearchSummary;
  offers: ISearchCompactOffer[];
  message?: string;
}
