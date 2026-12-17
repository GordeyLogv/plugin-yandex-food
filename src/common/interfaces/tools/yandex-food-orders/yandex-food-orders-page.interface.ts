import type { IYandexFoodOrderListItem } from "./yandex-food-order-list-item.interface.js";

export interface IYandexFoodOrdersPage {
  orders: IYandexFoodOrderListItem[];
  cursor: string | null;
  hasMore: boolean;
}
