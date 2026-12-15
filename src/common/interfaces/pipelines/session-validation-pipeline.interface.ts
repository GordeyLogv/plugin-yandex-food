import type { Cookie } from "playwright";

import type { SessionValidationStatus } from "../../enums";

export interface ISessionValidationPipeline {
  execute(cookies: Cookie[]): Promise<SessionValidationStatus>;
}
