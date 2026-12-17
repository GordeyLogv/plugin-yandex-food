import type { OfferRejectionReasonEnum } from "../../enums";

export interface ISearchSummaryReason {
  reason: OfferRejectionReasonEnum;
  label: string;
  count: number;
}

export interface ISearchSummary {
  found: number;
  places: number;
  rejected: number;
  reasons: ISearchSummaryReason[];
  considered: number;
  topCount: number;
}
