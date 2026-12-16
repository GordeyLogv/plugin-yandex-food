import type { OfferRejectionReasonEnum } from "../../../enums";

export interface IOfferSelectionDebugSample {
  placeSlug: string;
  placeTitle: string;
  title: string;
  categoryNames: string[];
  priceValue: number | null;
  weightGrams: number | null;
  relevance: number | null;
  reason: OfferRejectionReasonEnum;
}

export interface IOfferSelectionDebugRelevance {
  titleAndCategory: number;
  titleOnly: number;
  titlePrefix: number;
  categoryOnly: number;
  none: number;
}

export interface IOfferSelectionDebug {
  rejectedByCategory: Record<
    string,
    Partial<Record<OfferRejectionReasonEnum, number>>
  >;
  relevance: IOfferSelectionDebugRelevance;
  samples: IOfferSelectionDebugSample[];
}

export interface IOfferSelectionStats {
  places: number;
  offers: number;
  considered: number;
  rejected: {
    total: number;
    byReason: Partial<Record<OfferRejectionReasonEnum, number>>;
  };
  debug?: IOfferSelectionDebug;
  fallback?: boolean;
}
