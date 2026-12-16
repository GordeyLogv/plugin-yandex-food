import type { Cookie } from "playwright";

import type {
  IYandexFoodCoordinates,
  IYandexFoodSearchPlace,
} from "../tools/index.js";

export type TEnrichmentSkipReason =
  | "unavailable"
  | "no-items"
  | "budget"
  | "failed";

export interface IEnrichmentSkipped {
  unavailable: number;
  noItems: number;
  budget: number;
  failed: number;
}

export interface IEnrichmentResult {
  places: IYandexFoodSearchPlace[];
  skipped: IEnrichmentSkipped;
}

export interface IEnrichmentPipeline {
  execute(
    cookies: Cookie[],
    coordinates: IYandexFoodCoordinates,
    places: IYandexFoodSearchPlace[],
  ): Promise<IEnrichmentResult>;
}
