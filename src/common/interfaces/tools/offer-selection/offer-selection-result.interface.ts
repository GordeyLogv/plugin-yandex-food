import type { IOfferSelectionStats } from "./offer-selection-stats.interface.js";
import type { ISelectedOffer } from "./offer-selected-offer.interface.js";

export interface IOfferSelectionResult {
  selection: ISelectedOffer | null;
  stats: IOfferSelectionStats;
}
