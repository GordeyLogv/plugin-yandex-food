import type { OfferRejectionReasonEnum } from "../../../enums";

export interface IOfferSelectionStats {
  places: number;
  offers: number;
  considered: number;
  rejected: {
    total: number;
    byReason: Partial<Record<OfferRejectionReasonEnum, number>>;
  };
}
