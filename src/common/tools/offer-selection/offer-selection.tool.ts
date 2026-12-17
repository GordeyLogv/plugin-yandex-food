import { injectable } from "inversify";

import {
  OfferRejectionReasonEnum,
  OfferSelectionStrategyEnum,
} from "../../enums";

import type {
  IOfferSelectionDebug,
  IOfferSelectionMetrics,
  IOfferSelectionResult,
  IOfferSelectionStats,
  IOfferSelectionTool,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../../interfaces";

import {
  addRejectionToDebug,
  countDebugRelevance,
  createDebug,
} from "./debug.js";

import type { IPortionNutrients } from "./gates.js";
import {
  calculatePortionNutrients,
  hasAnomalousPrice,
  hasAnomalousWeight,
  hasPlausibleNutrition,
  hasRequiredNutrition,
  isSemiFinished,
  MIN_PROTEIN_PORTION_GRAMS,
  requiresNutrition,
} from "./gates.js";

import { getQueryTokens } from "./matching.js";

import type { ITotalPrice } from "./pricing.js";
import {
  calculateTotalPrice,
  getAverageDeliveryMinutes,
  getDiscountPercent,
} from "./pricing.js";

import type { TRelevanceKind } from "./relevance.js";
import { getRelevance } from "./relevance.js";

import type { ICandidateData } from "./scoring.js";
import {
  compare,
  MAX_SELECTED_OFFERS,
  scoreCandidates,
  toSelectedOffer,
} from "./scoring.js";

type TCandidateResult =
  | { candidate: ICandidateData }
  | { reason: OfferRejectionReasonEnum };

interface IPassResult {
  offers: number;
  byReason: Partial<Record<OfferRejectionReasonEnum, number>>;
  candidates: ICandidateData[];
  debug: IOfferSelectionDebug | null;
}

@injectable()
export class OfferSelectionTool implements IOfferSelectionTool {
  public execute(
    places: IYandexFoodSearchPlace[],
    strategy: OfferSelectionStrategyEnum,
    query: string,
  ): IOfferSelectionResult {
    const tokens = getQueryTokens(query);
    const pass = this.collectCandidates(places, strategy, tokens);

    return this.finish(places.length, pass, strategy);
  }

  private collectCandidates(
    places: IYandexFoodSearchPlace[],
    strategy: OfferSelectionStrategyEnum,
    tokens: string[],
  ): IPassResult {
    const byReason: Partial<Record<OfferRejectionReasonEnum, number>> = {};
    const candidates: ICandidateData[] = [];
    const debug = createDebug();
    let offers = 0;

    for (const place of places) {
      for (const item of place.items) {
        offers += 1;
        const relevance = getRelevance(item, tokens);

        if (debug !== null) {
          countDebugRelevance(debug, relevance);
        }

        const result = this.buildCandidate(place, item, strategy, relevance);

        if ("reason" in result) {
          byReason[result.reason] = (byReason[result.reason] ?? 0) + 1;

          if (debug !== null) {
            addRejectionToDebug(debug, place, item, result.reason, relevance);
          }

          continue;
        }

        candidates.push(result.candidate);
      }
    }

    return { offers, byReason, candidates, debug };
  }

  private finish(
    placesCount: number,
    pass: IPassResult,
    strategy: OfferSelectionStrategyEnum,
  ): IOfferSelectionResult {
    const stats: IOfferSelectionStats = {
      places: placesCount,
      offers: pass.offers,
      considered: pass.candidates.length,
      rejected: {
        total: pass.offers - pass.candidates.length,
        byReason: pass.byReason,
      },
      ...(pass.debug === null ? {} : { debug: pass.debug }),
    };
    const scored = scoreCandidates(pass.candidates, strategy);
    scored.sort((left, right) => compare(left, right, strategy));

    return {
      offers: scored
        .slice(0, MAX_SELECTED_OFFERS)
        .map((candidate) => toSelectedOffer(candidate)),
      stats,
    };
  }

  private buildCandidate(
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    strategy: OfferSelectionStrategyEnum,
    relevance: TRelevanceKind | null,
  ): TCandidateResult {
    if (relevance === null) {
      return { reason: OfferRejectionReasonEnum.NotRelevant };
    }

    if (isSemiFinished(item)) {
      return { reason: OfferRejectionReasonEnum.SemiFinished };
    }

    if (!place.available) {
      return { reason: OfferRejectionReasonEnum.Unavailable };
    }

    if (item.priceValue === null) {
      return { reason: OfferRejectionReasonEnum.NoPrice };
    }

    const delivery = place.deliveryInfo;

    if (
      delivery !== null &&
      item.priceValue < (delivery.minimalOrderCost ?? 0)
    ) {
      return { reason: OfferRejectionReasonEnum.BelowMinimalOrder };
    }

    if (hasAnomalousPrice(item)) {
      return { reason: OfferRejectionReasonEnum.AnomalousPrice };
    }

    if (hasAnomalousWeight(item)) {
      return { reason: OfferRejectionReasonEnum.AnomalousWeight };
    }

    if (item.weightGrams === null) {
      return { reason: OfferRejectionReasonEnum.NoWeight };
    }

    const portion = calculatePortionNutrients(item);
    const nutritionRejection = this.getNutritionRejection(
      item,
      strategy,
      portion,
    );

    if (nutritionRejection !== null) {
      return { reason: nutritionRejection };
    }

    const total = calculateTotalPrice(place, item);

    if (total === null) {
      return { reason: OfferRejectionReasonEnum.NoDelivery };
    }

    return {
      candidate: {
        place,
        item,
        metrics: this.buildMetrics(
          place,
          item,
          item.priceValue,
          total,
          portion,
        ),
        relevanceKind: relevance,
      },
    };
  }

  private getNutritionRejection(
    item: IYandexFoodSearchItem,
    strategy: OfferSelectionStrategyEnum,
    portion: IPortionNutrients,
  ): OfferRejectionReasonEnum | null {
    if (!requiresNutrition(strategy)) {
      return null;
    }

    if (!hasRequiredNutrition(item, strategy)) {
      return OfferRejectionReasonEnum.NoNutrition;
    }

    if (!hasPlausibleNutrition(item)) {
      return OfferRejectionReasonEnum.InvalidNutrition;
    }

    return (portion.proteinsPortion ?? 0) < MIN_PROTEIN_PORTION_GRAMS
      ? OfferRejectionReasonEnum.LowProteinPortion
      : null;
  }

  private buildMetrics(
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    price: number,
    total: ITotalPrice,
    portion: IPortionNutrients,
  ): IOfferSelectionMetrics {
    const nutrition = item.nutrition;

    return {
      price,
      oldPrice: item.oldPriceValue,
      discountPercent: getDiscountPercent(price, item.oldPriceValue),
      totalPrice: total.totalPrice,
      deliveryCost: total.deliveryCost,
      weightGrams: item.weightGrams,
      proteins100: nutrition?.per100g.proteins ?? null,
      calories100: nutrition?.per100g.calories ?? null,
      proteinsPortion: portion.proteinsPortion,
      caloriesPortion: portion.caloriesPortion,
      deliveryMinutes: getAverageDeliveryMinutes(place.deliveryInfo),
      rating: place.rating,
      ratingCount: place.ratingCount,
    };
  }
}
