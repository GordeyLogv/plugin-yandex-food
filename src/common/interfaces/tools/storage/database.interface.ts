import type { StatementSync } from "node:sqlite";

export interface IDatabase {
  prepare(sql: string): StatementSync;
  exec(sql: string): void;
}
