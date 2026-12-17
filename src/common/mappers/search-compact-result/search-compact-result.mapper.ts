import { injectable } from "inversify";

import type {
  IOfferSelectionStats,
  ISelectedOffer,
  ISearchCompactOffer,
  ISearchCompactResult,
  ISearchCompactResultInput,
  ISearchCompactResultMapper,
  ISearchSummary,
} from "../../interfaces";

import {
  OfferRejectionReasonEnum,
  OfferSelectionStrategyEnum,
} from "../../enums";

const REJECTION_REASON_LABELS: Record<OfferRejectionReasonEnum, string> = {
  [OfferRejectionReasonEnum.Unavailable]: "недоступно",
  [OfferRejectionReasonEnum.NoPrice]: "нет цены",
  [OfferRejectionReasonEnum.BelowMinimalOrder]: "ниже минимального заказа",
  [OfferRejectionReasonEnum.AnomalousPrice]: "аномальная цена",
  [OfferRejectionReasonEnum.AnomalousWeight]: "аномальный вес",
  [OfferRejectionReasonEnum.NoWeight]: "нет веса",
  [OfferRejectionReasonEnum.NoNutrition]: "нет КБЖУ",
  [OfferRejectionReasonEnum.InvalidNutrition]: "некорректное КБЖУ",
  [OfferRejectionReasonEnum.LowProteinPortion]: "мало белка в порции",
  [OfferRejectionReasonEnum.NoDelivery]: "нет доставки",
  [OfferRejectionReasonEnum.NotRelevant]: "не по запросу",
  [OfferRejectionReasonEnum.SemiFinished]: "полуфабрикат",
};

@injectable()
export class SearchCompactResultMapper implements ISearchCompactResultMapper {
  public map(input: ISearchCompactResultInput): ISearchCompactResult {
    const { query, address, strategy, userQuery, selectionResult } = input;
    const { offers, stats } = selectionResult;
    const message =
      offers.length === 0
        ? this.buildNoOffersMessage(userQuery, stats)
        : undefined;

    return {
      query,
      address,
      strategy,
      summary: this.buildSummary(stats, offers.length),
      offers: offers.map((offer) => this.mapOffer(offer, strategy)),
      ...(message === undefined ? {} : { message }),
    };
  }

  private buildNoOffersMessage(
    query: string,
    stats: IOfferSelectionStats,
  ): string {
    const rejectionSummary = this.buildRejectionSummary(stats);

    return (
      `По запросу «${query}» не найдено подходящего блюда. ` +
      `Основные причины отказов: ${rejectionSummary}. ` +
      `Плагин рассчитан на готовые блюда — попробуйте конкретное: бургер, пицца, шашлык, плов, суп.`
    );
  }

  private buildRejectionSummary(stats: IOfferSelectionStats): string {
    return Object.entries(stats.rejected.byReason)
      .sort(([, left], [, right]) => (right ?? 0) - (left ?? 0))
      .slice(0, 3)
      .map(([reason, count]) => `${reason} (${count ?? 0})`)
      .join(", ");
  }

  private buildSummary(
    stats: IOfferSelectionStats,
    topCount: number,
  ): ISearchSummary {
    const reasons = Object.entries(stats.rejected.byReason)
      .map(([reason, count]) => ({
        reason: reason as OfferRejectionReasonEnum,
        label:
          REJECTION_REASON_LABELS[reason as OfferRejectionReasonEnum] ?? reason,
        count: count ?? 0,
      }))
      .filter(({ count }) => count > 0)
      .sort(
        (left, right) =>
          right.count - left.count || left.label.localeCompare(right.label, "ru"),
      );

    return {
      found: stats.offers,
      places: stats.places,
      rejected: stats.rejected.total,
      reasons,
      considered: stats.considered,
      topCount,
    };
  }

  private mapOffer(
    offer: ISelectedOffer,
    strategy: OfferSelectionStrategyEnum,
  ): ISearchCompactOffer {
    const { place, item, metrics } = offer;

    return {
      place: {
        title: place.title,
        business: place.business,
        url: place.url,
        rating: place.rating,
        ratingCount: place.ratingCount,
        delivery: this.buildDeliveryLabel(offer),
        serviceFee: place.deliveryInfo?.serviceFee ?? null,
      },
      item: {
        title: item.title,
        weightGrams: item.weightGrams,
        categoryNames: item.categoryNames,
        nutrition:
          item.nutrition === null
            ? null
            : {
                per100g: item.nutrition.per100g,
                isEstimated: item.nutrition.isEstimated,
              },
      },
      metrics: {
        totalPrice: metrics.totalPrice,
        deliveryNote: this.buildDeliveryNote(offer),
        valueLabel: this.buildValueLabel(offer, strategy),
      },
    };
  }

  private buildDeliveryLabel(offer: ISelectedOffer): string | null {
    const { delivery, deliveryInfo } = offer.place;

    if (delivery !== null) {
      return delivery;
    }

    const deliveryMinutes = deliveryInfo?.deliveryMinutes ?? null;

    return deliveryMinutes === null
      ? null
      : deliveryMinutes.min === deliveryMinutes.max
        ? `${deliveryMinutes.min} мин`
        : `${deliveryMinutes.min}–${deliveryMinutes.max} мин`;
  }

  private buildDeliveryNote(offer: ISelectedOffer): string {
    const { totalPrice, price, deliveryCost } = offer.metrics;
    const smallOrderFee = totalPrice - price - deliveryCost;

    return deliveryCost === 0
      ? "с бесплатной доставкой"
      : smallOrderFee > 0
        ? "с доставкой и сбором"
        : "с доставкой";
  }

  private buildValueLabel(
    offer: ISelectedOffer,
    strategy: OfferSelectionStrategyEnum,
  ): string | null {
    const { metrics } = offer;

    switch (strategy) {
      case OfferSelectionStrategyEnum.BestValue:
        return metrics.weightGrams === null
          ? null
          : `${Math.round((metrics.weightGrams / metrics.totalPrice) * 100)} г/100 ₽`;
      case OfferSelectionStrategyEnum.ProteinLight:
        return metrics.proteins100 === null ||
          metrics.calories100 === null ||
          metrics.calories100 <= 0
          ? null
          : `${Math.round((metrics.proteins100 / metrics.calories100) * 100)} г белка/100 ккал`;
      case OfferSelectionStrategyEnum.ProteinValue:
        return metrics.proteinsPortion === null
          ? null
          : `${Math.round((metrics.proteinsPortion / metrics.totalPrice) * 100)} г белка/100 ₽`;
      default:
        return null;
    }
  }
}
