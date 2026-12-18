import { inject, injectable } from "inversify";

import type {
  IDatabase,
  ISessionRecord,
  ISessionRepository,
  SessionStatus,
} from "../../../../common/interfaces";
import type { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

interface ISessionRow {
  provider: string;
  state_encrypted: Uint8Array;
  created_at: string;
  updated_at: string;
  last_checked_at: string | null;
  status: string;
}

@injectable()
export class SessionRepository implements ISessionRepository {
  constructor(
    @inject(TOKENS.Database) private readonly database: IDatabase,
  ) {}

  public async create(provider: SessionProvider, stateEncrypted: Buffer): Promise<void> {
    const now = new Date().toISOString();
    this.database
      .prepare(
        `INSERT INTO auth_sessions (provider, state_encrypted, created_at, updated_at, last_checked_at, status)
         VALUES (?, ?, ?, ?, ?, 'active');`,
      )
      .run(provider, stateEncrypted, now, now, now);
  }

  public async update(provider: SessionProvider, stateEncrypted: Buffer): Promise<void> {
    const now = new Date().toISOString();
    const result = this.database
      .prepare(
        `UPDATE auth_sessions
         SET state_encrypted = ?, updated_at = ?, last_checked_at = ?, status = 'active'
         WHERE provider = ?;`,
      )
      .run(stateEncrypted, now, now, provider);
    if (Number(result.changes) === 0) {
      throw new Error(`Сессия для провайдера "${provider}" не найдена: обновлять нечего.`);
    }
  }

  public async markChecked(provider: SessionProvider, status: SessionStatus): Promise<void> {
    const now = new Date().toISOString();
    const result = this.database
      .prepare(
        `UPDATE auth_sessions
         SET status = ?, last_checked_at = ?
         WHERE provider = ?;`,
      )
      .run(status, now, provider);
    if (Number(result.changes) === 0) {
      throw new Error(`Сессия для провайдера "${provider}" не найдена: отмечать нечего.`);
    }
  }

  public async get(provider: SessionProvider): Promise<ISessionRecord | null> {
    const row = this.database
      .prepare(
        `SELECT provider, state_encrypted, created_at, updated_at, last_checked_at, status
         FROM auth_sessions
         WHERE provider = ?;`,
      )
      .get(provider) as ISessionRow | undefined;
    if (row === undefined) {
      return null;
    }
    return {
      provider: row.provider as SessionProvider,
      stateEncrypted: Buffer.from(row.state_encrypted),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastCheckedAt: row.last_checked_at,
      status: row.status as SessionStatus,
    };
  }

  public async delete(provider: SessionProvider): Promise<void> {
    this.database
      .prepare(
        `DELETE FROM auth_sessions
         WHERE provider = ?;`,
      )
      .run(provider);
  }
}
