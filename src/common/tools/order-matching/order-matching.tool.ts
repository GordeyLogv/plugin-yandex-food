import { injectable } from "inversify";

import type {
  IOrderMatch,
  IOrderMatchingTool,
  ISearchInCartOffer,
  IYandexFoodOrder,
  OrderMatchStatus,
} from "../../interfaces";

const ORDER_DATE_PATTERN =
  /^(\d{2})\.(\d{2})\.(\d{4}) в (\d{2}):(\d{2})$/;

@injectable()
export class OrderMatchingTool implements IOrderMatchingTool {
  public execute(
    candidates: ISearchInCartOffer[],
    orders: IYandexFoodOrder[],
  ): IOrderMatch[] {
    return candidates.flatMap((candidate) => {
      const status = this.resolveOutcome(candidate, orders);

      return status === null
        ? []
        : [
            {
              searchId: candidate.searchId,
              position: candidate.position,
              status,
            },
          ];
    });
  }

  private resolveOutcome(
    candidate: ISearchInCartOffer,
    orders: IYandexFoodOrder[],
  ): OrderMatchStatus | null {
    const addedAt = Date.parse(candidate.addedAt);
    let canceled = false;

    for (const order of orders) {
      const orderDate = this.parseOrderDate(order.createdAtText);

      if (
        Number.isNaN(addedAt) ||
        orderDate === null ||
        orderDate.getTime() < addedAt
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
        return "ordered";
      }

      if (status === "canceled") {
        canceled = true;
      }
    }

    return canceled ? "canceled" : null;
  }

  private parseOrderDate(value: string): Date | null {
    const match = ORDER_DATE_PATTERN.exec(value);

    if (match === null) {
      return null;
    }

    const [, day, month, year, hours, minutes] = match;
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hours),
      Number(minutes),
    );

    return Number.isNaN(date.getTime()) ? null : date;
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
