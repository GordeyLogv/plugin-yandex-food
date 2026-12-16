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
const MIN_TOKEN_LENGTH = 3;
const STEM_LENGTH = 4;
const SHORT_TOKEN_TAIL_MAX = 2;
const INFLECTION_TAIL_MAX = 2;
const MAX_ANOMALOUS_DISCOUNT_PERCENT = 90;
const MIN_ANOMALOUS_PRICE = 50;
const MIN_PLAUSIBLE_WEIGHT_GRAMS = 5;
const MAX_PLAUSIBLE_WEIGHT_GRAMS = 10_000;
const MIN_PROTEIN_PORTION_GRAMS = 20;

const STOP_WORDS = new Set([
  "без",
  "бы",
  "все",
  "всё",
  "где",
  "для",
  "его",
  "ее",
  "если",
  "есть",
  "ещё",
  "еще",
  "заказать",
  "или",
  "их",
  "как",
  "когда",
  "купить",
  "между",
  "мне",
  "меня",
  "можно",
  "мой",
  "моя",
  "мои",
  "надо",
  "над",
  "наш",
  "недорого",
  "нужно",
  "очень",
  "под",
  "про",
  "самая",
  "самое",
  "самый",
  "там",
  "тут",
  "хочу",
  "цена",
  "цены",
  "через",
  "что",
  "чтобы",
  "эта",
  "эти",
  "это",
  "этот",
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function createStem(token: string): string {
  return token.length >= STEM_LENGTH ? token.slice(0, STEM_LENGTH) : token;
}

type TRelevanceKind =
  | "title-only"
  | "title-and-category"
  | "title-prefix"
  | "category-only"
  | "weak";

interface IRelevanceResult {
  factor: number;
  kind: TRelevanceKind;
}

interface ICandidateData {
  place: IYandexFoodSearchPlace;
  item: IYandexFoodSearchItem;
  metrics: IOfferSelectionMetrics;
  relevance: number;
  relevanceKind: TRelevanceKind;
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

interface IPassResult {
  offers: number;
  byReason: Partial<Record<OfferRejectionReasonEnum, number>>;
  candidates: ICandidateData[];
  debug: IOfferSelectionDebug | null;
}

interface INormalizationValues {
  proteinPortions: number[];
  caloriePortions: number[];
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
    const tokens = this.getQueryTokens(query);
    const strict = this.collectCandidates(places, strategy, tokens, false);

    if (strict.candidates.length > 0) {
      return this.finish(places.length, strict, strategy, "relevant", false);
    }

    const weak = this.collectCandidates(places, strategy, tokens, true);

    if (weak.debug !== null && strict.debug !== null) {
      weak.debug.relevance = strict.debug.relevance;
    }

    return this.finish(places.length, weak, strategy, "weak", true);
  }

  private collectCandidates(
    places: IYandexFoodSearchPlace[],
    strategy: OfferSelectionStrategyEnum,
    tokens: string[],
    allowWeak: boolean,
  ): IPassResult {
    const byReason: Partial<Record<OfferRejectionReasonEnum, number>> = {};
    const candidates: ICandidateData[] = [];
    const debug = this.createDebug();
    let offers = 0;

    for (const place of places) {
      for (const item of place.items) {
        offers += 1;
        const strictRelevance = this.getRelevance(item, tokens);
        const relevance: IRelevanceResult | null =
          strictRelevance ??
          (allowWeak ? { factor: 1, kind: "weak" } : null);

        if (!allowWeak && debug !== null) {
          this.countDebugRelevance(debug, strictRelevance);
        }

        const result = this.buildCandidate(place, item, strategy, relevance);

        if ("reason" in result) {
          byReason[result.reason] = (byReason[result.reason] ?? 0) + 1;

          if (debug !== null) {
            this.addRejectionToDebug(
              debug,
              place,
              item,
              result.reason,
              relevance,
            );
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
    match: "relevant" | "weak",
    fallback: boolean,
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
      ...(fallback ? { fallback: true } : {}),
    };

    if (pass.candidates.length === 0) {
      return { selection: null, stats };
    }

    const scored = this.scoreCandidates(pass.candidates, strategy);
    scored.sort((left, right) => this.compare(left, right, strategy));

    return {
      selection: this.toSelectedOffer(scored[0], strategy, match),
      stats,
    };
  }

  private buildCandidate(
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    strategy: OfferSelectionStrategyEnum,
    relevance: IRelevanceResult | null,
  ): TCandidateResult {
    if (relevance === null) {
      return { reason: OfferRejectionReasonEnum.NotRelevant };
    }

    if (!place.available) {
      return { reason: OfferRejectionReasonEnum.Unavailable };
    }

    if (item.priceValue === null) {
      return { reason: OfferRejectionReasonEnum.NoPrice };
    }

    if (this.hasAnomalousPrice(item)) {
      return { reason: OfferRejectionReasonEnum.AnomalousPrice };
    }

    if (this.hasAnomalousWeight(item)) {
      return { reason: OfferRejectionReasonEnum.AnomalousWeight };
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

    if (
      this.requiresNutrition(strategy) &&
      (this.calculatePortionNutrients(item).proteinsPortion ?? 0) <
        MIN_PROTEIN_PORTION_GRAMS
    ) {
      return { reason: OfferRejectionReasonEnum.LowProteinPortion };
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
        relevance: relevance.factor,
        relevanceKind: relevance.kind,
      },
    };
  }

  private hasAnomalousPrice(item: IYandexFoodSearchItem): boolean {
    if (item.priceValue === null) {
      return false;
    }

    const discountPercent = this.getDiscountPercent(
      item.priceValue,
      item.oldPriceValue,
    );

    return (
      discountPercent > MAX_ANOMALOUS_DISCOUNT_PERCENT ||
      (item.oldPriceValue === null && item.priceValue < MIN_ANOMALOUS_PRICE)
    );
  }

  private hasAnomalousWeight(item: IYandexFoodSearchItem): boolean {
    return (
      item.weightGrams !== null &&
      (item.weightGrams < MIN_PLAUSIBLE_WEIGHT_GRAMS ||
        item.weightGrams > MAX_PLAUSIBLE_WEIGHT_GRAMS)
    );
  }

  private requiresWeight(strategy: OfferSelectionStrategyEnum): boolean {
    return true;
  }

  private getQueryTokens(query: string): string[] {
    const tokens = normalizeText(query)
      .split(" ")
      .filter(
        (token) =>
          token.length >= MIN_TOKEN_LENGTH &&
          !/^\d+$/.test(token) &&
          !STOP_WORDS.has(token),
      );

    return [...new Set(tokens)];
  }

  private getRelevance(
    item: IYandexFoodSearchItem,
    tokens: string[],
  ): IRelevanceResult | null {
    if (tokens.length === 0) {
      return null;
    }

    let hasCategoryOnly = false;
    let hasPrefixOnly = false;
    let anyInCategory = false;

    for (const token of tokens) {
      const kind = this.titleMatchKind(item, token);
      const inCategory = this.matchesCategory(item, token);

      if (kind === "none" && !inCategory) {
        return null;
      }

      if (kind === "none" && inCategory) {
        hasCategoryOnly = true;
      }

      if (kind === "prefix") {
        hasPrefixOnly = true;
      }

      if (inCategory) {
        anyInCategory = true;
      }
    }

    if (hasCategoryOnly) {
      return { factor: 0.9, kind: "category-only" };
    }

    if (hasPrefixOnly) {
      return { factor: 1, kind: "title-prefix" };
    }

    if (anyInCategory) {
      return { factor: 1, kind: "title-and-category" };
    }

    return { factor: 1, kind: "title-only" };
  }

  private titleMatchKind(
    item: IYandexFoodSearchItem,
    token: string,
  ): "strong" | "prefix" | "none" {
    const words = normalizeText(item.title).split(" ");
    const stem = createStem(token);
    let hasPrefix = false;

    for (const word of words) {
      if (this.isStrongTitleWord(word, token)) {
        return "strong";
      }

      if (token.length >= STEM_LENGTH && word.startsWith(stem)) {
        hasPrefix = true;
      }
    }

    return hasPrefix ? "prefix" : "none";
  }

  private isStrongTitleWord(word: string, token: string): boolean {
    if (word === token) {
      return true;
    }

    const tailMax =
      token.length === MIN_TOKEN_LENGTH
        ? SHORT_TOKEN_TAIL_MAX
        : INFLECTION_TAIL_MAX;

    if (word.startsWith(token)) {
      return word.length - token.length <= tailMax;
    }

    return token.length > MIN_TOKEN_LENGTH && word.endsWith(token);
  }

  private matchesCategory(
    item: IYandexFoodSearchItem,
    token: string,
  ): boolean {
    return item.categoryNames.some((category) =>
      this.matchesText(normalizeText(category), token),
    );
  }

  private matchesText(text: string, token: string): boolean {
    return text.split(" ").some((word) => this.matchesWord(word, token));
  }

  private matchesWord(word: string, token: string): boolean {
    if (token.length === MIN_TOKEN_LENGTH) {
      return (
        word.startsWith(token) &&
        word.length - token.length <= SHORT_TOKEN_TAIL_MAX
      );
    }

    return word.startsWith(createStem(token)) || word.endsWith(token);
  }

  private createDebug(): IOfferSelectionDebug | null {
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

  private countDebugRelevance(
    debug: IOfferSelectionDebug,
    relevance: IRelevanceResult | null,
  ): void {
    switch (relevance?.kind) {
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

  private addRejectionToDebug(
    debug: IOfferSelectionDebug,
    place: IYandexFoodSearchPlace,
    item: IYandexFoodSearchItem,
    reason: OfferRejectionReasonEnum,
    relevance: IRelevanceResult | null,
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
        relevance: relevance?.factor ?? null,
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

    if (nutrition === null) {
      return false;
    }

    const proteins = nutrition.per100g.proteins;

    if (proteins === null || proteins <= 0) {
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
    const portion = this.calculatePortionNutrients(item);
    const scoringPrice =
      item.oldPriceValue !== null && item.oldPriceValue > price
        ? item.oldPriceValue
        : price;

    return {
      price,
      scoringPrice,
      oldPrice: item.oldPriceValue,
      discountPercent: this.getDiscountPercent(price, item.oldPriceValue),
      totalPrice: total.totalPrice,
      deliveryCost: total.deliveryCost,
      weightGrams: item.weightGrams,
      proteins100: nutrition?.per100g.proteins ?? null,
      calories100: nutrition?.per100g.calories ?? null,
      proteinsPortion: portion.proteinsPortion,
      caloriesPortion: portion.caloriesPortion,
      deliveryMinutes: this.getAverageDeliveryMinutes(place.deliveryInfo),
      rating: place.rating,
      ratingCount: place.ratingCount,
    };
  }

  private calculatePortionNutrients(item: IYandexFoodSearchItem): {
    proteinsPortion: number | null;
    caloriesPortion: number | null;
  } {
    const weight = item.weightGrams;
    const nutrients = item.nutrition?.per100g;

    if (weight === null || nutrients === undefined) {
      return { proteinsPortion: null, caloriesPortion: null };
    }

    return {
      proteinsPortion:
        nutrients.proteins === null
          ? null
          : Math.round((nutrients.proteins * weight) / 10) / 10,
      caloriesPortion:
        nutrients.calories === null
          ? null
          : Math.round((nutrients.calories * weight) / 10) / 10,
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
      proteinPortions: this.collectValues(candidates, "proteinsPortion"),
      caloriePortions: this.collectValues(candidates, "caloriesPortion"),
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
          this.normalize(
            candidate.metrics.proteinsPortion ?? 0,
            values.proteinPortions,
          ) +
          (1 -
            this.normalize(
              candidate.metrics.caloriesPortion ?? 0,
              values.caloriePortions,
            ))
        );
      case OfferSelectionStrategyEnum.ProteinValue:
        return (
          this.normalize(
            candidate.metrics.proteinsPortion ?? 0,
            values.proteinPortions,
          ) +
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
        ? (1 - this.normalize(candidate.metrics.totalPrice, prices)) *
          PRICE_WEIGHT
        : 0;
    const estimated =
      strategy !== OfferSelectionStrategyEnum.BestValue &&
      candidate.item.nutrition?.isEstimated === true
        ? ESTIMATED_FACTOR
        : 1;

    return {
      base,
      relevance: candidate.relevance,
      discount,
      rating,
      time,
      price,
      estimated,
      final:
        base *
        (1 + discount + rating - time + price) *
        estimated *
        candidate.relevance,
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

  private relevanceRank(kind: TRelevanceKind): number {
    switch (kind) {
      case "title-and-category":
      case "title-only":
        return 3;
      case "title-prefix":
        return 2;
      case "category-only":
        return 1;
      case "weak":
        return 0;
      default:
        return 0;
    }
  }

  private compare(
    left: IScoredCandidate,
    right: IScoredCandidate,
    strategy: OfferSelectionStrategyEnum,
  ): number {
    const byRelevance =
      this.relevanceRank(right.relevanceKind) -
      this.relevanceRank(left.relevanceKind);

    if (byRelevance !== 0) {
      return byRelevance;
    }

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

  private toSelectedOffer(
    candidate: IScoredCandidate,
    strategy: OfferSelectionStrategyEnum,
    match: "relevant" | "weak",
  ): ISelectedOffer {
    const { items: _items, ...placeWithoutItems } = candidate.place;

    return {
      place: placeWithoutItems,
      item: candidate.item,
      metrics: candidate.metrics,
      score: candidate.score,
      match,
      reasons: this.buildReasons(strategy, candidate, candidate.score),
    };
  }

  private buildReasons(
    strategy: OfferSelectionStrategyEnum,
    candidate: ICandidateData,
    score: IOfferSelectionScore,
  ): string[] {
    const metrics = candidate.metrics;
    const weight =
      metrics.weightGrams === null ? "—" : `${metrics.weightGrams} г`;
    const price = `${metrics.totalPrice} ₽`;
    const proteins =
      metrics.proteinsPortion === null ? "—" : `${metrics.proteinsPortion} г`;
    const calories =
      metrics.caloriesPortion === null ? "—" : `${metrics.caloriesPortion} ккал`;
    const reasons: string[] = [];

    switch (strategy) {
      case OfferSelectionStrategyEnum.BestValue:
        reasons.push(`${weight} за ${price} — ${score.base.toFixed(2)} г/₽`);
        break;
      case OfferSelectionStrategyEnum.ProteinLight:
        reasons.push(`${proteins} белка и ${calories} на порцию`);
        break;
      case OfferSelectionStrategyEnum.ProteinValue:
        reasons.push(`${proteins} белка на порцию, ${weight}, ${price}`);
        break;
    }

    if (metrics.discountPercent > 0) {
      reasons.push(`скидка ${metrics.discountPercent.toFixed(0)}%`);
    }

    if (candidate.relevance < 1) {
      reasons.push("совпадение по категории");
    }

    if (candidate.relevanceKind === "title-prefix") {
      reasons.push("совпадение по названию неточное (по началу слова)");
    }

    if (candidate.relevanceKind === "weak") {
      reasons.push("совпадение только по поисковой выдаче");
    }

    if (metrics.totalPrice !== metrics.price) {
      reasons.push(`с доставкой ${metrics.totalPrice} ₽`);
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
