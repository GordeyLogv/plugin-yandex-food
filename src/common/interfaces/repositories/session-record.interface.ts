import type { SessionProvider } from "../../enums";

export type SessionStatus = "unknown" | "active" | "expired";

export interface ISessionRecord {
  readonly provider: SessionProvider;
  readonly stateEncrypted: Buffer;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lastCheckedAt: string | null;
  readonly status: SessionStatus;
}
