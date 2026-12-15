import type { INormalizedCommand } from "../normalized-request";

export interface ISearchService {
  execute(normalizedRequest: INormalizedCommand): Promise<string>;
}
