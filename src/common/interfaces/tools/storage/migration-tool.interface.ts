import type { DatabaseSync } from "node:sqlite";

export interface IMigrationTool {
  execute(database: DatabaseSync): Promise<void>;
}
