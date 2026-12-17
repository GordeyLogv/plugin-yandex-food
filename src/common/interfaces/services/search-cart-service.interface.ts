import type { INormalizedSearchCartCommand } from "../normalized-request";
import type { ISearchCartResult } from "../search";

export interface ISearchCartService {
  execute(
    normalizedRequest: INormalizedSearchCartCommand,
  ): Promise<ISearchCartResult>;
}
