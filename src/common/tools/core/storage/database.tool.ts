import { injectable } from "inversify";

import { DatabaseSync } from "node:sqlite";

import type { IDatabaseTool } from "../../../interfaces";

@injectable()
export class DatabaseTool implements IDatabaseTool {
  public open(databasePath: string): DatabaseSync {
    return new DatabaseSync(databasePath);
  }
}
