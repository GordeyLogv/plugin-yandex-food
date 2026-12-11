import type { INormalizedCommand } from "../normalized-request";

export interface ICommandAgregator {
  execute(normalizedRequest: INormalizedCommand): Promise<string>;
}
