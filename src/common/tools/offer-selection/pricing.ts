import type {
  IYandexFoodPlaceDelivery,
  IYandexFoodSearchItem,
  IYandexFoodSearchPlace,
} from "../../interfaces";

const MIN_TOTAL_PRICE = 1;

export interface ITotalPrice {
  totalPrice: number;
  deliveryCost: number;
}

export function calculateTotalPrice(
  place: IYandexFoodSearchPlace,
  item: IYandexFoodSearchItem,
): ITotalPrice | null {
  const delivery = place.deliveryInfo;

  if (delivery === null || item.priceValue === null) {
    return null;
  }

  const base = Math.max(item.priceValue, delivery.minimalOrderCost ?? 0);
  const deliveryCost = findDeliveryCost(delivery, base);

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

function findDeliveryCost(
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

export function getDiscountPercent(
  price: number,
  oldPrice: number | null,
): number {
  return oldPrice === null || oldPrice <= price
    ? 0
    : ((oldPrice - price) / oldPrice) * 100;
}

export function getAverageDeliveryMinutes(
  delivery: IYandexFoodPlaceDelivery | null,
): number | null {
  const minutes = delivery?.deliveryMinutes;

  return minutes === null || minutes === undefined
    ? null
    : (minutes.min + minutes.max) / 2;
}
