import type { IYandexFoodOrderItem } from "./yandex-food-order-item.interface.js";

export interface IYandexFoodOrder {
  orderNumber: string;
  placeName: string;
  placeSlug: string | null;
  statusText: string;
  placedAt: string | null;
  deliveryAddress: string | null;
  totalPrice: number | null;
  currencySign: string | null;
  items: IYandexFoodOrderItem[];
}
