import type { INormalizedSearchCommand } from "../normalized-request";
import type { ISearchResult } from "../search";

export interface ISearchTopService {
  execute(
    normalizedRequest: INormalizedSearchCommand,
  ): Promise<ISearchResult>;
}
