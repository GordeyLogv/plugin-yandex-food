import type { INormalizedCommand } from "../normalized-request";
import type { ISearchCompactResult } from "../search";

export interface ISearchService {
  execute(normalizedRequest: INormalizedCommand): Promise<ISearchCompactResult>;
}
