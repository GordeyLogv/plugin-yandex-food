import type { Cookie } from "playwright";

import type {
  IYandexFoodCoordinates,
  IYandexFoodSearchPlace,
} from "../tools/index.js";

export interface IEnrichmentPipeline {
  execute(
    cookies: Cookie[],
    coordinates: IYandexFoodCoordinates,
    places: IYandexFoodSearchPlace[],
  ): Promise<IYandexFoodSearchPlace[]>;
}
