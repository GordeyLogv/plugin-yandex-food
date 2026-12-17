import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  CreateStorageTool,
  DatabaseTool,
  MigrationTool,
} from "../common/tools/storage";

async function tempDir(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "yandex-food-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test("CreateStorageTool создаёт вложенный каталог и возвращает абсолютные пути", async (t) => {
  const root = await tempDir(t);
  const tool = new CreateStorageTool();
  const target = join(root, "nested", "data");

  const result = await tool.execute({ DirPath: target });

  assert.equal(result.dataDir, await realpath(target));
  assert.equal(result.database, join(result.dataDir, "storage.sqlite"));
  assert.ok((await stat(target)).isDirectory());

  const repeated = await tool.execute({ DirPath: target });
  assert.deepEqual(repeated, result);
});

test("CreateStorageTool пробрасывает ошибку, если путь занят файлом", async (t) => {
  const root = await tempDir(t);
  const occupied = join(root, "occupied");
  await writeFile(occupied, "file");
  const tool = new CreateStorageTool();

  await assert.rejects(() => tool.execute({ DirPath: occupied }));
});

test("DatabaseTool открывает файловую БД с нужными PRAGMA", async (t) => {
  const root = await tempDir(t);
  const tool = new DatabaseTool();
  const database = tool.open(join(root, "storage.sqlite"));

  try {
    const busyTimeout = database.prepare("PRAGMA busy_timeout").get() as {
      timeout: number;
    };
    const journalMode = database.prepare("PRAGMA journal_mode").get() as {
      journal_mode: string;
    };
    const foreignKeys = database.prepare("PRAGMA foreign_keys").get() as {
      foreign_keys: number;
    };

    assert.equal(busyTimeout.timeout, 5000);
    assert.equal(journalMode.journal_mode, "wal");
    assert.equal(foreignKeys.foreign_keys, 1);
  } finally {
    database.close();
  }
});

test("DatabaseTool пробрасывает ошибку открытия недоступного пути", async (t) => {
  const root = await tempDir(t);
  const tool = new DatabaseTool();

  assert.throws(() => tool.open(join(root, "missing", "storage.sqlite")));
});

test("MigrationTool применяет миграции по порядку, создаёт схему и идемпотентен", async (t) => {
  const root = await tempDir(t);
  const database = new DatabaseTool().open(join(root, "storage.sqlite"));

  try {
    const tool = new MigrationTool();
    await tool.execute(database);

    const applied = database
      .prepare("SELECT name FROM schema_migrations ORDER BY name")
      .all() as Array<{ name: string }>;
    assert.deepEqual(
      applied.map((item) => item.name),
      [
        "001_create_auth_sessions.sql",
        "002_create_search_results.sql",
        "003_add_cart_support.sql",
        "004_add_order_outcomes.sql",
        "005_add_order_statistics.sql",
      ],
    );

    const tables = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as Array<{ name: string }>;
    assert.deepEqual(
      tables.map((item) => item.name),
      [
        "auth_sessions",
        "orders",
        "schema_migrations",
        "search_offer_categories",
        "search_offer_items",
        "search_offer_metrics",
        "search_offer_nutrition",
        "search_offer_places",
        "search_offers",
        "search_results",
      ],
    );

    const offerColumns = database
      .prepare("PRAGMA table_info(search_offers)")
      .all() as Array<{ name: string }>;
    const offerColumnNames = offerColumns.map((column) => column.name);
    assert.ok(offerColumnNames.includes("selected_at"));
    assert.ok(offerColumnNames.includes("in_cart_at"));
    assert.ok(offerColumnNames.includes("order_number"));

    const itemColumns = database
      .prepare("PRAGMA table_info(search_offer_items)")
      .all() as Array<{ name: string }>;
    assert.ok(itemColumns.some((column) => column.name === "primary_category"));

    await tool.execute(database);

    const appliedAgain = database
      .prepare("SELECT COUNT(*) AS count FROM schema_migrations")
      .get() as { count: number };
    assert.equal(appliedAgain.count, 5);
  } finally {
    database.close();
  }
});

test("MigrationTool откатывает транзакцию при ошибке миграции", async (t) => {
  const root = await tempDir(t);
  const database = new DatabaseTool().open(join(root, "storage.sqlite"));

  try {
    database.exec("CREATE TABLE orders (id INTEGER)");
    const tool = new MigrationTool();

    await assert.rejects(() => tool.execute(database));

    const tables = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      )
      .all() as Array<{ name: string }>;
    const names = tables.map((table) => table.name);
    assert.equal(names.includes("schema_migrations"), false);
    assert.equal(names.includes("auth_sessions"), false);
    assert.equal(names.includes("orders"), true);
  } finally {
    database.close();
  }
});
