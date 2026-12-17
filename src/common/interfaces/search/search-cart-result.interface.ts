import type { SearchOfferStatus } from "../repositories/search-offer-status.interface.js";

export interface ISearchCartResult {
  searchId: number;
  position: number;
  status: SearchOfferStatus;
  message: string;
  cartId?: string;
  positionId?: number;
  itemId?: number;
  quantity?: number;
  total?: number;
}
