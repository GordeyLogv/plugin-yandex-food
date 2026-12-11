import type { DatabaseSync } from "node:sqlite";

export interface IDatabaseTool {
  open(databasePath: string): DatabaseSync;
}
