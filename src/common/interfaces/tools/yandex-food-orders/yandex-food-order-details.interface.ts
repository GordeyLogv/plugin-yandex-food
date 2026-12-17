import type { IYandexFoodOrderItem } from "./yandex-food-order-item.interface.js";

export interface IYandexFoodOrderDetails {
  orderNumber: string;
  placeName: string | null;
  placeSlug: string | null;
  statusText: string;
  createdAtText: string;
  items: IYandexFoodOrderItem[];
}
