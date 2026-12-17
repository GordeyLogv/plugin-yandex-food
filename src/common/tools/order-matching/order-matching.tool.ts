import { injectable } from "inversify";

import type {
  IOrderMatch,
  IOrderMatchingTool,
  IOrderRecord,
  ISearchInCartOffer,
  IYandexFoodOrder,
  OrderMatchStatus,
} from "../../interfaces";

interface IResolvedMatch {
  status: OrderMatchStatus;
  order: IOrderRecord;
}

@injectable()
export class OrderMatchingTool implements IOrderMatchingTool {
  public execute(
    candidates: ISearchInCartOffer[],
    orders: IYandexFoodOrder[],
  ): IOrderMatch[] {
    return candidates.flatMap((candidate) => {
      const match = this.resolveOutcome(candidate, orders);

      return match === null
        ? []
        : [
            {
              searchId: candidate.searchId,
              position: candidate.position,
              status: match.status,
              order: match.order,
            },
          ];
    });
  }

  private resolveOutcome(
    candidate: ISearchInCartOffer,
    orders: IYandexFoodOrder[],
  ): IResolvedMatch | null {
    const addedAt = Date.parse(candidate.addedAt);
    let canceled: IResolvedMatch | null = null;

    for (const order of orders) {
      if (order.placedAt === null) {
        continue;
      }

      const orderTime = Date.parse(order.placedAt);

      if (
        Number.isNaN(addedAt) ||
        Number.isNaN(orderTime) ||
        orderTime < addedAt
      ) {
        continue;
      }

      if (!this.matchesPlace(order, candidate)) {
        continue;
      }

      if (!this.matchesItem(order, candidate)) {
        continue;
      }

      const status = this.classifyStatus(order.statusText);

      if (status === "ordered") {
        return {
          status,
          order: this.toOrderRecord(order, order.placedAt),
        };
      }

      if (status === "canceled") {
        canceled = {
          status,
          order: this.toOrderRecord(order, order.placedAt),
        };
      }
    }

    return canceled;
  }

  private toOrderRecord(
    order: IYandexFoodOrder,
    placedAt: string,
  ): IOrderRecord {
    return {
      orderNumber: order.orderNumber,
      placedAt,
      totalPrice: order.totalPrice,
      currencySign: order.currencySign,
      deliveryAddress: order.deliveryAddress,
      placeSlug: order.placeSlug,
      placeTitle: order.placeName,
    };
  }

  private matchesPlace(
    order: IYandexFoodOrder,
    candidate: ISearchInCartOffer,
  ): boolean {
    if (order.placeSlug !== null) {
      return order.placeSlug === candidate.placeSlug;
    }

    const placeTitle = this.normalizeText(candidate.placeTitle);

    return (
      placeTitle !== "" &&
      this.normalizeText(order.placeName) === placeTitle
    );
  }

  private matchesItem(
    order: IYandexFoodOrder,
    candidate: ISearchInCartOffer,
  ): boolean {
    const itemTitle = this.normalizeText(candidate.itemTitle);

    return (
      itemTitle !== "" &&
      order.items.some(
        (item) => this.normalizeText(item.title) === itemTitle,
      )
    );
  }

  private classifyStatus(statusText: string): OrderMatchStatus | null {
    const status = this.normalizeText(statusText);

    if (
      status.includes("доставлен") ||
      status.includes("завершен") ||
      status.includes("получен")
    ) {
      return "ordered";
    }

    return status.includes("отмен") ? "canceled" : null;
  }

  private normalizeText(value: string): string {
    return value
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }
}
