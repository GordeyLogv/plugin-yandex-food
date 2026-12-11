import type { INormalizedRequest } from "../normalized-request";

export interface ICommandAgregator {
  execute(normalizedRequest: INormalizedRequest): Promise<string>;
}
