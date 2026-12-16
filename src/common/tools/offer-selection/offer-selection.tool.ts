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
const MIN_TOTAL_PRICE = 1;
const MAX_NUTRIENT_MASS_GRAMS = 100;
const MAX_PROTEIN_GRAMS = 35;
const MAX_CALORIES_PER_100G = 600;
const MIN_PROTEIN_PER_100G = 4;
const MIN_TOKEN_LENGTH = 3;
const STEM_LENGTH = 4;
const INFLECTION_TAIL_MAX = 2;
const MAX_ANOMALOUS_DISCOUNT_PERCENT = 90;
const MIN_ANOMALOUS_PRICE = 50;
const MIN_PLAUSIBLE_WEIGHT_GRAMS = 5;
const MAX_PLAUSIBLE_WEIGHT_GRAMS = 1_200;
const MIN_PROTEIN_PORTION_GRAMS = 20;
const MAX_SELECTED_OFFERS = 5;

const SEMI_FINISHED_MARKERS = ["заморож", "охлажд", "полуфабр", "вари"];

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
  kind: TRelevanceKind;
}

interface ICandidateData {
  place: IYandexFoodSearchPlace;
  item: IYandexFoodSearchItem;
  metrics: IOfferSelectionMetrics;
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

@injectable()
export class OfferSelectionTool implements IOfferSelectionTool {
  public execute(
    places: IYandexFoodSearchPlace[],
    strategy: OfferSelectionStrategyEnum,
    query: string,
  ): IOfferSelectionResult {
    const tokens = this.getQueryTokens(query);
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
    const debug = this.createDebug();
    let offers = 0;

    for (const place of places) {
      for (const item of place.items) {
        offers += 1;
        const relevance = this.getRelevance(item, tokens);

        if (debug !== null) {
          this.countDebugRelevance(debug, relevance);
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
    const scored = this.scoreCandidates(pass.candidates, strategy);
    scored.sort((left, right) => this.compare(left, right, strategy));

    return {
      offers: scored
        .slice(0, MAX_SELECTED_OFFERS)
        .map((candidate) => this.toSelectedOffer(candidate)),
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

    if (this.isSemiFinished(item)) {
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

    if (this.hasAnomalousPrice(item)) {
      return { reason: OfferRejectionReasonEnum.AnomalousPrice };
    }

    if (this.hasAnomalousWeight(item)) {
      return { reason: OfferRejectionReasonEnum.AnomalousWeight };
    }

    if (item.weightGrams === null) {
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

  private isSemiFinished(item: IYandexFoodSearchItem): boolean {
    const words = [
      ...normalizeText(item.title).split(" "),
      ...item.categoryNames.flatMap((category) =>
        normalizeText(category).split(" "),
      ),
    ];

    return words.some((word) =>
      SEMI_FINISHED_MARKERS.some((marker) => word.startsWith(marker)),
    );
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
      return { kind: "category-only" };
    }

    if (hasPrefixOnly) {
      return { kind: "title-prefix" };
    }

    if (anyInCategory) {
      return { kind: "title-and-category" };
    }

    return { kind: "title-only" };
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

    if (word.startsWith(token)) {
      return word.length - token.length <= INFLECTION_TAIL_MAX;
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
        word.length - token.length <= INFLECTION_TAIL_MAX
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
        relevance:
          relevance === null ? null : this.relevanceRank(relevance.kind),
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

    const { proteins, calories } = nutrition.per100g;

    if (proteins === null || proteins < MIN_PROTEIN_PER_100G) {
      return false;
    }

    return strategy === OfferSelectionStrategyEnum.ProteinLight
      ? calories !== null && calories > 0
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

    return {
      price,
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
    return candidates.map((candidate) => {
      const base = this.calculateBase(candidate, strategy);

      return {
        ...candidate,
        base,
        score: { base },
      };
    });
  }

  private calculateBase(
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

    const byBase = right.score.base - left.score.base;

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

  private toSelectedOffer(candidate: IScoredCandidate): ISelectedOffer {
    const { items: _items, ...placeWithoutItems } = candidate.place;

    return {
      place: placeWithoutItems,
      item: candidate.item,
      metrics: candidate.metrics,
      score: candidate.score,
    };
  }
}
