import type { SearchOfferStatus } from "../repositories/search-offer-status.interface.js";

export interface ISearchFeedbackResult {
  searchId: number;
  position: number;
  status: SearchOfferStatus;
}
