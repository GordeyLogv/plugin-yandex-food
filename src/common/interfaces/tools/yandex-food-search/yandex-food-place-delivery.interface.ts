export interface IYandexFoodDeliveryStep {
  minOrderCost: number;
  maxOrderCost: number | null;
  deliveryCost: number;
}

export interface IYandexFoodSmallOrderFee {
  amount: number;
  threshold: number;
}

export interface IYandexFoodPlaceDelivery {
  minimalOrderCost: number | null;
  freeDeliveryFrom: number | null;
  steps: IYandexFoodDeliveryStep[];
  smallOrderFee: IYandexFoodSmallOrderFee | null;
  serviceFee: string | null;
  deliveryMinutes: { min: number; max: number } | null;
  conditionsText: string | null;
  promos: string[];
}
