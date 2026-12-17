import type { OfferSelectionStrategyEnum } from "../../enums";

import type { IOfferSelectionResult } from "../tools";

export interface ISearchCompactResultInput {
  query: string;
  address: string;
  strategy: OfferSelectionStrategyEnum;
  userQuery: string;
  selectionResult: IOfferSelectionResult;
}
