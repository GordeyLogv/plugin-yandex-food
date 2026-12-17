import type { IYandexFoodCoordinates } from "../tools";

import type { SearchOfferStatus } from "./search-offer-status.interface.js";

export interface ISearchCartOffer {
  searchId: number;
  position: number;
  status: SearchOfferStatus;
  placeSlug: string;
  placeBusiness: string | null;
  menuItemId: number | null;
  itemTitle: string;
  address: string;
  coordinates: IYandexFoodCoordinates | null;
}
