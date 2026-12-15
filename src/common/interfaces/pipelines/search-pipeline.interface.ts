import type { Cookie } from "playwright";

import type { IYandexFoodSearchResult } from "../tools/index.js";

export interface ISearchPipeline {
  execute(
    cookies: Cookie[],
    query: string,
    address?: string,
  ): Promise<IYandexFoodSearchResult>;
}