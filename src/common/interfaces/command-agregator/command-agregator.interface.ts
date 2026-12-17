import type { INormalizedCommand } from "../normalized-request";
import type { ISearchCompactResult } from "../search";

export interface ICommandAgregator {
  execute(normalizedRequest: INormalizedCommand): Promise<ISearchCompactResult>;
}
