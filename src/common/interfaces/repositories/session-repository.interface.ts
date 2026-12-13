import type { SessionProvider } from "../../enums";

import type { ISessionRecord, SessionStatus } from "./session-record.interface.js";

export interface ISessionRepository {
  create(provider: SessionProvider, stateEncrypted: Buffer): Promise<void>;
  update(provider: SessionProvider, stateEncrypted: Buffer): Promise<void>;
  markChecked(provider: SessionProvider, status: SessionStatus): Promise<void>;
  get(provider: SessionProvider): Promise<ISessionRecord | null>;
  delete(provider: SessionProvider): Promise<void>;
}
