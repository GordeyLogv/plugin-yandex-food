import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { injectable } from "inversify";

import type { IMigrationTool } from "../../../interfaces";

@injectable()
export class MigrationTool implements IMigrationTool {
  public async execute(database: DatabaseSync): Promise<void> {
    const migrationsDir = resolve(__dirname, "../../../../../migrations");
    const names = (await readdir(migrationsDir))
      .filter((name) => /^\d{3}_.+\.sql$/.test(name))
      .sort();
    const migrations = await Promise.all(
      names.map(async (name) => ({
        name,
        sql: await readFile(resolve(migrationsDir, name), "utf8"),
      })),
    );

    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          name TEXT PRIMARY KEY NOT NULL,
          applied_at TEXT NOT NULL
        ) STRICT
      `);
      const applied = database.prepare("SELECT name FROM schema_migrations WHERE name = ?");
      const record = database.prepare(
        "INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)",
      );

      for (const migration of migrations) {
        if (applied.get(migration.name)) continue;
        database.exec(migration.sql);
        record.run(migration.name, new Date().toISOString());
      }
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
}
