import type { INormalizedRequest } from "../normalized-request";

export interface ICommandAgregator {
  execute(request: INormalizedRequest): Promise<string>;
}
