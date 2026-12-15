import type { Page } from "playwright";

import type { IYandexFoodCoordinates } from "../yandex-food-addresses/index.js";

import type { IYandexFoodPlaceCard } from "./yandex-food-place-card.interface.js";

export interface IYandexFoodPlaceCardAdapter {
  execute(
    page: Page,
    brandSlug: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodPlaceCard | null>;
}
