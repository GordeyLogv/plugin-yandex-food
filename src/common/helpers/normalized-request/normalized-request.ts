import { injectable } from "inversify";

import type { INormalizedRequestHelper } from "../../interfaces";

@injectable()
export class NormalizedRequestHelper implements INormalizedRequestHelper {
  execute(_request: string[]): ReturnType<INormalizedRequestHelper["execute"]> {
    throw new Error("Request normalization is not implemented");
  }
}
