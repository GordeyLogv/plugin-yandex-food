import { injectable } from "inversify";

import {
  OfferRejectionReasonEnum,
  OfferSelectionStrategyEnum,
} from "../../enums";

import type {
  IOfferSelectionDebug,
  IOfferSelectionMetrics,
  IOfferSelectionResult,
  IOfferSelectionScore,
  IOfferSelectionStats,
  IOfferSelectionTool,
  ISelectedOffer,
  IYandexFoodPlaceDelivery,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../../interfaces";

const DEBUG_ENV = "OFFER_SELECTION_DEBUG";
const MAX_DEBUG_SAMPLES = 10;
const MIN_RATING_COUNT = 20;
const DISCOUNT_SATURATION_PERCENT = 40;
const DISCOUNT_WEIGHT = 0.2;
const RATING_NEUTRAL = 3;
const RATING_RANGE = 2;
const RATING_WEIGHT = 0.1;
const TIME_MIN_MINUTES = 20;
const TIME_RANGE_MINUTES = 40;
const TIME_WEIGHT = 0.1;
const PRICE_WEIGHT = 0.1;
const ESTIMATED_FACTOR = 0.95;
const MIN_TOTAL_PRICE = 1;
const MAX_NUTRIENT_MASS_GRAMS = 100;
const MAX_PROTEIN_GRAMS = 35;
const MAX_CALORIES_PER_100G = 600;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function createStem(token: string): string {
  return token.length > 4
    ? token.slice(0, Math.max(4, token.length - 2))
    : token;
}

interface ICandidateData {
  place: IYandexFoodSearchPlace;
  item: IYandexFoodSearchItem;
  metrics: IOfferSelectionMetrics;
}

interface IScoredCandidate extends ICandidateData {
  base: number;
  score: IOfferSelectionScore;
}

interface ITotalPrice {
  totalPrice: number;
  deliveryCost: number;
}

interface ICandidateAccepted {
  candidate: ICandidateData;
}

interface ICandidateRejected {
  reason: OfferRejectionReasonEnum;
}

type TCandidateResult = ICandidateAccepted | ICandidateRejected;

interface INormalizationValues {
  proteins: number[];
  calories: number[];
  weights: number[];
  prices: number[];
}

@injectable()
export class OfferSelectionTool implements IOfferSelectionTool {
  public execute(
    places: IYandexFoodSearchPlace[],
    strategy: OfferSelectionStrategyEnum,
    query: string,
  ): IOfferSelectionResult {
    const byReason: Partial<Record<OfferRejectionReasonEnum, number>> = {};
    const candidates: ICandidateData[] = [];
    const tokens = this.getQueryTokens(query);
    const debug = this.createDebug();
    let offers = 0;

    for (const place of places) {
      for (const item of place.items) {
        offers += 1;
        const result = this.buildCandidate(place, item, strategy, tokens);

        if ("reason" in result) {
          byReason[result.reason] = (byReason[result.reason] ?? 0) + 1;

          if (debug !== null) {
            this.addRejectionToDebug(
              debug,
              place,
              item,
              result.reason,
              tokens,
            );
          }

          continue;
        }

        candidates.push(result.candidate);
      }
    }

    const stats: IOfferSelectionStats = {
      places: places.length,
      offers,
      considered: candidates.length,
      rejected: {
        total: offers - candidates.length,
        byReason,
      },
      ...(debug === null ? {} : { debug }),
    };

    if (candidates.length === 0) {
      return { selection: null, stats };
    }

    const scored = this.scoreCandidates(candidates, strategy);
    scored.sort((left, right) => this.compare(left, right, strategy));

    return {
      selection: this.toSelectedOffer(scored[0], strategy),
      stats,
    };
  }

  private buildCandidate(
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    strategy: OfferSelectionStrategyEnum,
    tokens: string[],
  ): TCandidateResult {
    if (!this.isRelevant(item, tokens)) {
      return { reason: OfferRejectionReasonEnum.NotRelevant };
    }

    if (!place.available) {
      return { reason: OfferRejectionReasonEnum.Unavailable };
    }

    if (item.priceValue === null) {
      return { reason: OfferRejectionReasonEnum.NoPrice };
    }

    if (this.requiresWeight(strategy) && item.weightGrams === null) {
      return { reason: OfferRejectionReasonEnum.NoWeight };
    }

    if (
      this.requiresNutrition(strategy) &&
      !this.hasNutrition(item, strategy)
    ) {
      return { reason: OfferRejectionReasonEnum.NoNutrition };
    }

    if (
      this.requiresNutrition(strategy) &&
      !this.hasPlausibleNutrition(item)
    ) {
      return { reason: OfferRejectionReasonEnum.InvalidNutrition };
    }

    const total = this.calculateTotalPrice(place, item);

    if (total === null) {
      return { reason: OfferRejectionReasonEnum.NoDelivery };
    }

    return {
      candidate: {
        place,
        item,
        metrics: this.buildMetrics(place, item, item.priceValue, total),
      },
    };
  }

  private requiresWeight(strategy: OfferSelectionStrategyEnum): boolean {
    return strategy !== OfferSelectionStrategyEnum.ProteinLight;
  }

  private getQueryTokens(query: string): string[] {
    return [
      ...new Set(
        normalizeText(query)
          .split(" ")
          .filter((token) => token.length >= 4 && !/^\d+$/.test(token)),
      ),
    ];
  }

  private isRelevant(
    item: IYandexFoodSearchItem,
    tokens: string[],
  ): boolean {
    return tokens.length === 0
      ? true
      : this.matchesTitle(item, tokens) && this.matchesCategory(item, tokens);
  }

  private matchesTitle(
    item: IYandexFoodSearchItem,
    tokens: string[],
  ): boolean {
    const title = normalizeText(item.title);

    return tokens.some((token) => title.includes(createStem(token)));
  }

  private matchesCategory(
    item: IYandexFoodSearchItem,
    tokens: string[],
  ): boolean {
    return item.categoryNames.some((category) => {
      const normalized = normalizeText(category);

      return tokens.some((token) => normalized.includes(createStem(token)));
    });
  }

  private createDebug(): IOfferSelectionDebug | null {
    return process.env[DEBUG_ENV] === "1"
      ? {
          rejectedByCategory: {},
          relevance: {
            titleMatchedCategoryMissed: 0,
            titleMissedCategoryMatched: 0,
            bothMissed: 0,
          },
          samples: [],
        }
      : null;
  }

  private addRejectionToDebug(
    debug: IOfferSelectionDebug,
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    reason: OfferRejectionReasonEnum,
    tokens: string[],
  ): void {
    const categoryKey =
      item.categoryNames.length === 0
        ? "(без категории)"
        : item.categoryNames.join(" | ");
    const byCategory = debug.rejectedByCategory[categoryKey] ?? {};

    byCategory[reason] = (byCategory[reason] ?? 0) + 1;
    debug.rejectedByCategory[categoryKey] = byCategory;

    if (reason === OfferRejectionReasonEnum.NotRelevant) {
      const titleMatches = this.matchesTitle(item, tokens);
      const categoryMatches = this.matchesCategory(item, tokens);

      if (titleMatches && !categoryMatches) {
        debug.relevance.titleMatchedCategoryMissed += 1;
      } else if (!titleMatches && categoryMatches) {
        debug.relevance.titleMissedCategoryMatched += 1;
      } else if (!titleMatches && !categoryMatches) {
        debug.relevance.bothMissed += 1;
      }
    }

    if (debug.samples.length < MAX_DEBUG_SAMPLES) {
      debug.samples.push({
        placeSlug: place.slug,
        placeTitle: place.title,
        title: item.title,
        categoryNames: item.categoryNames,
        priceValue: item.priceValue,
        weightGrams: item.weightGrams,
        reason,
      });
    }
  }

  private requiresNutrition(strategy: OfferSelectionStrategyEnum): boolean {
    return strategy !== OfferSelectionStrategyEnum.BestValue;
  }

  private hasNutrition(
    item: IYandexFoodSearchItem,
    strategy: OfferSelectionStrategyEnum,
  ): boolean {
    const nutrition = item.nutrition;

    if (nutrition === null || nutrition.per100g.proteins === null) {
      return false;
    }

    return strategy === OfferSelectionStrategyEnum.ProteinLight
      ? nutrition.per100g.calories !== null
      : true;
  }

  private hasPlausibleNutrition(item: IYandexFoodSearchItem): boolean {
    const nutrients = item.nutrition?.per100g;

    if (nutrients === undefined || nutrients.proteins === null) {
      return true;
    }

    if (nutrients.proteins > MAX_PROTEIN_GRAMS) {
      return false;
    }

    if (
      nutrients.calories !== null &&
      nutrients.calories > MAX_CALORIES_PER_100G
    ) {
      return false;
    }

    if (nutrients.fats === null || nutrients.carbohydrates === null) {
      return true;
    }

    return (
      nutrients.proteins + nutrients.fats + nutrients.carbohydrates <=
      MAX_NUTRIENT_MASS_GRAMS
    );
  }

  private calculateTotalPrice(
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
  ): ITotalPrice | null {
    const delivery = place.deliveryInfo;

    if (delivery === null || item.priceValue === null) {
      return null;
    }

    const base = Math.max(item.priceValue, delivery.minimalOrderCost ?? 0);
    const deliveryCost = this.findDeliveryCost(delivery, base);

    if (deliveryCost === null) {
      return null;
    }

    const fee =
      delivery.smallOrderFee !== null &&
      base < delivery.smallOrderFee.threshold
        ? delivery.smallOrderFee.amount
        : 0;

    return {
      totalPrice: Math.max(base + deliveryCost + fee, MIN_TOTAL_PRICE),
      deliveryCost,
    };
  }

  private findDeliveryCost(
    delivery: IYandexFoodPlaceDelivery,
    base: number,
  ): number | null {
    if (delivery.steps.length > 0) {
      const step =
        delivery.steps.find(
          (item) =>
            base >= item.minOrderCost &&
            (item.maxOrderCost === null || base <= item.maxOrderCost),
        ) ?? delivery.steps[delivery.steps.length - 1];

      return step?.deliveryCost ?? null;
    }

    return delivery.freeDeliveryFrom !== null &&
      base >= delivery.freeDeliveryFrom
      ? 0
      : null;
  }

  private buildMetrics(
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    price: number,
    total: ITotalPrice,
  ): IOfferSelectionMetrics {
    const nutrition = item.nutrition;

    return {
      price,
      oldPrice: item.oldPriceValue,
      discountPercent: this.getDiscountPercent(price, item.oldPriceValue),
      totalPrice: total.totalPrice,
      deliveryCost: total.deliveryCost,
      weightGrams: item.weightGrams,
      proteins100: nutrition?.per100g.proteins ?? null,
      calories100: nutrition?.per100g.calories ?? null,
      deliveryMinutes: this.getAverageDeliveryMinutes(place.deliveryInfo),
      rating: place.rating,
      ratingCount: place.ratingCount,
    };
  }

  private getDiscountPercent(
    price: number,
    oldPrice: number | null,
  ): number {
    return oldPrice === null || oldPrice <= price
      ? 0
      : ((oldPrice - price) / oldPrice) * 100;
  }

  private getAverageDeliveryMinutes(
    delivery: IYandexFoodPlaceDelivery | null,
  ): number | null {
    const minutes = delivery?.deliveryMinutes;

    return minutes === null || minutes === undefined
      ? null
      : (minutes.min + minutes.max) / 2;
  }

  private scoreCandidates(
    candidates: ICandidateData[],
    strategy: OfferSelectionStrategyEnum,
  ): IScoredCandidate[] {
    const values: INormalizationValues = {
      proteins: this.collectValues(candidates, "proteins100"),
      calories: this.collectValues(candidates, "calories100"),
      weights: this.collectValues(candidates, "weightGrams"),
      prices: this.collectValues(candidates, "totalPrice"),
    };

    return candidates.map((candidate) => {
      const base = this.calculateBase(candidate, strategy, values);

      return {
        ...candidate,
        base,
        score: this.buildScore(candidate, base, strategy, values.prices),
      };
    });
  }

  private collectValues(
    candidates: ICandidateData[],
    field: keyof IOfferSelectionMetrics,
  ): number[] {
    return candidates.flatMap((candidate) => {
      const value = candidate.metrics[field];

      return typeof value === "number" ? [value] : [];
    });
  }

  private calculateBase(
    candidate: ICandidateData,
    strategy: OfferSelectionStrategyEnum,
    values: INormalizationValues,
  ): number {
    switch (strategy) {
      case OfferSelectionStrategyEnum.BestValue:
        return candidate.metrics.weightGrams === null
          ? 0
          : candidate.metrics.weightGrams / candidate.metrics.totalPrice;
      case OfferSelectionStrategyEnum.ProteinLight:
        return (
          this.normalize(candidate.metrics.proteins100 ?? 0, values.proteins) +
          (1 - this.normalize(candidate.metrics.calories100 ?? 0, values.calories))
        );
      case OfferSelectionStrategyEnum.ProteinValue:
        return (
          this.normalize(candidate.metrics.proteins100 ?? 0, values.proteins) +
          this.normalize(candidate.metrics.weightGrams ?? 0, values.weights) +
          (1 - this.normalize(candidate.metrics.totalPrice, values.prices))
        );
      default:
        return 0;
    }
  }

  private normalize(value: number, values: number[]): number {
    if (values.length === 0) {
      return 0.5;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);

    return max === min ? 0.5 : (value - min) / (max - min);
  }

  private buildScore(
    candidate: ICandidateData,
    base: number,
    strategy: OfferSelectionStrategyEnum,
    prices: number[],
  ): IOfferSelectionScore {
    const discount =
      Math.min(
        candidate.metrics.discountPercent / DISCOUNT_SATURATION_PERCENT,
        1,
      ) * DISCOUNT_WEIGHT;
    const rating = this.calculateRatingFactor(candidate.metrics);
    const time = this.calculateTimeFactor(candidate.metrics.deliveryMinutes);
    const price =
      strategy === OfferSelectionStrategyEnum.ProteinLight
        ? (1 - this.normalize(candidate.metrics.totalPrice, prices)) * PRICE_WEIGHT
        : 0;
    const estimated =
      strategy !== OfferSelectionStrategyEnum.BestValue &&
      candidate.item.nutrition?.isEstimated === true
        ? ESTIMATED_FACTOR
        : 1;

    return {
      base,
      discount,
      rating,
      time,
      price,
      estimated,
      final: base * (1 + discount + rating - time + price) * estimated,
    };
  }

  private calculateRatingFactor(metrics: IOfferSelectionMetrics): number {
    return metrics.rating === null ||
      metrics.ratingCount === null ||
      metrics.ratingCount < MIN_RATING_COUNT
      ? 0
      : ((metrics.rating - RATING_NEUTRAL) / RATING_RANGE) * RATING_WEIGHT;
  }

  private calculateTimeFactor(minutes: number | null): number {
    if (minutes === null) {
      return 0;
    }

    const ratio = Math.min(
      Math.max((minutes - TIME_MIN_MINUTES) / TIME_RANGE_MINUTES, 0),
      1,
    );

    return ratio * TIME_WEIGHT;
  }

  private compare(
    left: IScoredCandidate,
    right: IScoredCandidate,
    strategy: OfferSelectionStrategyEnum,
  ): number {
    const byFinal = right.score.final - left.score.final;

    if (byFinal !== 0) {
      return byFinal;
    }

    const byBase = right.base - left.base;

    if (byBase !== 0) {
      return byBase;
    }

    const byStrategy = this.compareByStrategy(left, right, strategy);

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

  private compareByStrategy(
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
          (right.metrics.proteins100 ?? -1) -
          (left.metrics.proteins100 ?? -1);

        return byProtein !== 0
          ? byProtein
          : (right.metrics.weightGrams ?? 0) -
              (left.metrics.weightGrams ?? 0);
      }
      case OfferSelectionStrategyEnum.ProteinValue:
        return (
          (right.metrics.proteins100 ?? -1) -
          (left.metrics.proteins100 ?? -1)
        );
      default:
        return 0;
    }
  }

  private toSelectedOffer(
    candidate: IScoredCandidate,
    strategy: OfferSelectionStrategyEnum,
  ): ISelectedOffer {
    const { items: _items, ...placeWithoutItems } = candidate.place;

    return {
      place: placeWithoutItems,
      item: candidate.item,
      metrics: candidate.metrics,
      score: candidate.score,
      reasons: this.buildReasons(strategy, candidate.metrics, candidate.score),
    };
  }

  private buildReasons(
    strategy: OfferSelectionStrategyEnum,
    metrics: IOfferSelectionMetrics,
    score: IOfferSelectionScore,
  ): string[] {
    const weight =
      metrics.weightGrams === null ? "—" : `${metrics.weightGrams} г`;
    const price = `${metrics.totalPrice} ₽`;
    const proteins =
      metrics.proteins100 === null ? "—" : `${metrics.proteins100} г`;
    const calories =
      metrics.calories100 === null ? "—" : `${metrics.calories100} ккал`;
    const reasons: string[] = [];

    switch (strategy) {
      case OfferSelectionStrategyEnum.BestValue:
        reasons.push(`${weight} за ${price} — ${score.base.toFixed(2)} г/₽`);
        break;
      case OfferSelectionStrategyEnum.ProteinLight:
        reasons.push(`${proteins} белка и ${calories} на 100 г`);
        break;
      case OfferSelectionStrategyEnum.ProteinValue:
        reasons.push(`${proteins} белка на 100 г, ${weight}, ${price}`);
        break;
    }

    if (metrics.discountPercent > 0) {
      reasons.push(`скидка ${metrics.discountPercent.toFixed(0)}%`);
    }

    if (metrics.rating !== null) {
      reasons.push(`рейтинг ${metrics.rating} (${metrics.ratingCount ?? 0})`);
    }

    if (metrics.deliveryMinutes !== null) {
      reasons.push(`доставка ${Math.round(metrics.deliveryMinutes)} мин`);
    }

    if (score.estimated < 1) {
      reasons.push("КБЖУ приблизительные");
    }

    return reasons;
  }
}
