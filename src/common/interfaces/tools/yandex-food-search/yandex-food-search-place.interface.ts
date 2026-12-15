import type { IYandexFoodPlaceDelivery } from "./yandex-food-place-delivery.interface.js";
import type { IYandexFoodSearchItem } from "./yandex-food-search-item.interface.js";

export interface IYandexFoodSearchPlace {
  slug: string;
  brandSlug: string | null;
  title: string;
  business: string | null;
  available: boolean;
  availableTo: string | null;
  url: string | null;
  delivery: string | null;
  priceCategory: string | null;
  tags: string[];
  lowerMeta: string[];
  pictureUrl: string | null;
  rating: number | null;
  ratingCount: number | null;
  deliveryInfo: IYandexFoodPlaceDelivery | null;
  items: IYandexFoodSearchItem[];
}
