import { injectable } from "inversify";

import { DatabaseSync } from "node:sqlite";

import type { IDatabaseTool } from "../../interfaces";

@injectable()
export class DatabaseTool implements IDatabaseTool {
  public open(databasePath: string): DatabaseSync {
    const database = new DatabaseSync(databasePath);

    try {
      database.exec("PRAGMA busy_timeout = 5000");
      database.exec("PRAGMA journal_mode = WAL");
      database.exec("PRAGMA foreign_keys = ON");
    } catch (error) {
      database.close();
      throw error;
    }

    return database;
  }
}
