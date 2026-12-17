import type { SessionProvider } from "../../enums";
import type { ISearchCompactResult } from "../search";
import type { IYandexFoodCoordinates } from "../tools";
import type { ISelectedOffer } from "../tools/offer-selection";

import type { IOrderMatchRecord } from "./order-match-record.interface.js";
import type { IProfileStatisticsRow } from "./profile-statistics-row.interface.js";
import type { ISearchCartOffer } from "./search-cart-offer.interface.js";
import type { ISearchInCartOffer } from "./search-in-cart-offer.interface.js";
import type { SearchOfferStatus } from "./search-offer-status.interface.js";

export interface ISearchResultRepository {
  create(
    provider: SessionProvider,
    result: ISearchCompactResult,
    offers: ISelectedOffer[],
    coordinates: IYandexFoodCoordinates,
  ): Promise<number>;
  updateStatus(
    searchId: number,
    position: number,
    status: SearchOfferStatus,
  ): Promise<void>;
  selectOffer(searchId: number, position: number): Promise<void>;
  getOfferForCart(searchId: number): Promise<ISearchCartOffer | null>;
  getInCartOffers(): Promise<ISearchInCartOffer[]>;
  saveOrderMatches(matches: IOrderMatchRecord[]): Promise<void>;
  getProfileStatisticsData(): Promise<IProfileStatisticsRow[]>;
}
