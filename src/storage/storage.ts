import { inject, injectable } from "inversify";
import type { DatabaseSync } from "node:sqlite";

import type {
  ICreateStorageTool,
  IDatabase,
  IDatabaseTool,
  IMigrationTool,
  INormalizedDataDir,
} from "../common/interfaces";

import { TOKENS } from "../di/tokens.js";

@injectable()
export class Storage {
  private database: DatabaseSync | null = null;

  constructor(
    @inject(TOKENS.CreateStorageTool)
    private readonly createStorageTool: ICreateStorageTool,
    @inject(TOKENS.DatabaseTool)
    private readonly databaseTool: IDatabaseTool,
    @inject(TOKENS.MigrationTool)
    private readonly migrationTool: IMigrationTool,
  ) {}

  public async initialize(dataDir: INormalizedDataDir): Promise<void> {
    if (this.database !== null) {
      throw new Error("Storage is already initialized");
    }

    const storage = await this.createStorageTool.execute(dataDir);
    const database = this.databaseTool.open(storage.database);

    try {
      await this.migrationTool.execute(database);
    } catch (error) {
      try {
        database.close();
      } catch {
        // Ошибка закрытия не должна маскировать исходную ошибку миграции.
      }
      throw error;
    }

    this.database = database;
  }

  public getDatabase(): IDatabase {
    if (this.database === null) {
      throw new Error("Database is not initialized or already closed");
    }

    return this.database;
  }

  public close(): void {
    const database = this.database;
    this.database = null;

    if (database !== null) {
      database.close();
    }
  }
}
