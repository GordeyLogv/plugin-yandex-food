import type { OfferRejectionReasonEnum } from "../../enums";

import type {
  IOfferSelectionDebug,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../../interfaces";

import type { TRelevanceKind } from "./relevance.js";
import { relevanceRank } from "./relevance.js";

const DEBUG_ENV = "OFFER_SELECTION_DEBUG";
const MAX_DEBUG_SAMPLES = 10;

export function createDebug(): IOfferSelectionDebug | null {
  return process.env[DEBUG_ENV] === "1"
    ? {
        rejectedByCategory: {},
        relevance: {
          titleAndCategory: 0,
          titleOnly: 0,
          titlePrefix: 0,
          categoryOnly: 0,
          none: 0,
        },
        samples: [],
      }
    : null;
}

export function countDebugRelevance(
  debug: IOfferSelectionDebug,
  relevance: TRelevanceKind | null,
): void {
  switch (relevance) {
    case "title-and-category":
      debug.relevance.titleAndCategory += 1;
      break;
    case "title-only":
      debug.relevance.titleOnly += 1;
      break;
    case "title-prefix":
      debug.relevance.titlePrefix += 1;
      break;
    case "category-only":
      debug.relevance.categoryOnly += 1;
      break;
    default:
      debug.relevance.none += 1;
  }
}

export function addRejectionToDebug(
  debug: IOfferSelectionDebug,
  place: IYandexFoodSearchPlace,
  item: IYandexFoodSearchItem,
  reason: OfferRejectionReasonEnum,
  relevance: TRelevanceKind | null,
): void {
  const categoryKey =
    item.categoryNames.length === 0
      ? "(без категории)"
      : item.categoryNames.join(" | ");
  const byCategory = debug.rejectedByCategory[categoryKey] ?? {};

  byCategory[reason] = (byCategory[reason] ?? 0) + 1;
  debug.rejectedByCategory[categoryKey] = byCategory;

  if (debug.samples.length < MAX_DEBUG_SAMPLES) {
    debug.samples.push({
      placeSlug: place.slug,
      placeTitle: place.title,
      title: item.title,
      categoryNames: item.categoryNames,
      priceValue: item.priceValue,
      weightGrams: item.weightGrams,
      relevance: relevance === null ? null : relevanceRank(relevance),
      reason,
    });
  }
}
