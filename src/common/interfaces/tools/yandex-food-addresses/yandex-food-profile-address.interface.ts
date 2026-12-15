import type { IYandexFoodCoordinates } from "./yandex-food-coordinates.interface.js";

export interface IYandexFoodProfileAddress {
  typeId: number;
  fullText: string;
  coordinates: IYandexFoodCoordinates;
}