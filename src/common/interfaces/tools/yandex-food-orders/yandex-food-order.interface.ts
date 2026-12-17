import type { IYandexFoodOrderItem } from "./yandex-food-order-item.interface.js";

export interface IYandexFoodOrder {
  orderNumber: string;
  placeName: string;
  placeSlug: string | null;
  statusText: string;
  createdAtText: string;
  items: IYandexFoodOrderItem[];
}
