import { OfferSelectionStrategyEnum } from "../../enums";

import type {
  IOfferSelectionMetrics,
  IOfferSelectionScore,
  ISelectedOffer,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../../interfaces";

import type { TRelevanceKind } from "./relevance.js";
import { relevanceRank } from "./relevance.js";

export const MAX_SELECTED_OFFERS = 5;

export interface ICandidateData {
  place: IYandexFoodSearchPlace;
  item: IYandexFoodSearchItem;
  metrics: IOfferSelectionMetrics;
  relevanceKind: TRelevanceKind;
}

export interface IScoredCandidate extends ICandidateData {
  score: IOfferSelectionScore;
}

export function scoreCandidates(
  candidates: ICandidateData[],
  strategy: OfferSelectionStrategyEnum,
): IScoredCandidate[] {
  return candidates.map((candidate) => {
    const base = calculateBase(candidate, strategy);

    return {
      ...candidate,
      score: { base },
    };
  });
}

function calculateBase(
  candidate: ICandidateData,
  strategy: OfferSelectionStrategyEnum,
): number {
  switch (strategy) {
    case OfferSelectionStrategyEnum.BestValue:
      return (
        (candidate.metrics.weightGrams ?? 0) / candidate.metrics.totalPrice
      );
    case OfferSelectionStrategyEnum.ProteinLight:
      return (
        (candidate.metrics.proteins100 ?? 0) /
        (candidate.metrics.calories100 ?? 1) /
        candidate.metrics.totalPrice
      );
    case OfferSelectionStrategyEnum.ProteinValue:
      return (
        (candidate.metrics.proteinsPortion ?? 0) /
        candidate.metrics.totalPrice
      );
    default:
      return 0;
  }
}

export function compare(
  left: IScoredCandidate,
  right: IScoredCandidate,
  strategy: OfferSelectionStrategyEnum,
): number {
  const byRelevance =
    relevanceRank(right.relevanceKind) - relevanceRank(left.relevanceKind);

  if (byRelevance !== 0) {
    return byRelevance;
  }

  const byBase = right.score.base - left.score.base;

  if (byBase !== 0) {
    return byBase;
  }

  const byStrategy = compareByStrategy(left, right, strategy);

  if (byStrategy !== 0) {
    return byStrategy;
  }

  const byPrice = left.metrics.totalPrice - right.metrics.totalPrice;

  if (byPrice !== 0) {
    return byPrice;
  }

  const byRating =
    (right.metrics.rating ?? -1) - (left.metrics.rating ?? -1);

  if (byRating !== 0) {
    return byRating;
  }

  const byRatingCount =
    (right.metrics.ratingCount ?? -1) - (left.metrics.ratingCount ?? -1);

  if (byRatingCount !== 0) {
    return byRatingCount;
  }

  return `${left.place.slug}:${left.item.publicId ?? ""}`.localeCompare(
    `${right.place.slug}:${right.item.publicId ?? ""}`,
  );
}

function compareByStrategy(
  left: IScoredCandidate,
  right: IScoredCandidate,
  strategy: OfferSelectionStrategyEnum,
): number {
  switch (strategy) {
    case OfferSelectionStrategyEnum.BestValue:
      return (
        (right.metrics.weightGrams ?? 0) -
        (left.metrics.weightGrams ?? 0)
      );
    case OfferSelectionStrategyEnum.ProteinLight: {
      const byProtein =
        (right.metrics.proteinsPortion ?? -1) -
        (left.metrics.proteinsPortion ?? -1);

      return byProtein !== 0
        ? byProtein
        : (right.metrics.weightGrams ?? 0) -
            (left.metrics.weightGrams ?? 0);
    }
    case OfferSelectionStrategyEnum.ProteinValue:
      return (
        (right.metrics.proteinsPortion ?? -1) -
        (left.metrics.proteinsPortion ?? -1)
      );
    default:
      return 0;
  }
}

export function toSelectedOffer(candidate: IScoredCandidate): ISelectedOffer {
  const { items: _items, ...placeWithoutItems } = candidate.place;

  return {
    place: placeWithoutItems,
    item: candidate.item,
    metrics: candidate.metrics,
    score: candidate.score,
  };
}
