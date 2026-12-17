import type { INormalizedCommand } from "../normalized-request";
import type { SearchCommandResult } from "../search";

export interface ICommandAgregator {
  execute(normalizedRequest: INormalizedCommand): Promise<SearchCommandResult>;
}
