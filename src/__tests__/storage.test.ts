import assert from "node:assert/strict";
import { test } from "node:test";

import type { DatabaseSync } from "node:sqlite";

import type {
  ICreateStorageTool,
  IDatabaseTool,
  IMigrationTool,
} from "../common/interfaces";

import { Storage } from "../storage";

function fakeDatabase(closeError?: Error): {
  database: DatabaseSync;
  closeCalls: () => number;
} {
  let closeCalls = 0;
  const database = {
    close: (): void => {
      closeCalls += 1;
      if (closeError !== undefined) {
        throw closeError;
      }
    },
    prepare: (): never => {
      throw new Error("unexpected prepare");
    },
    exec: (): never => {
      throw new Error("unexpected exec");
    },
  } as unknown as DatabaseSync;

  return { database, closeCalls: () => closeCalls };
}

function createStorage(options: {
  database?: DatabaseSync;
  migrate?: IMigrationTool["execute"];
  createError?: Error;
  openError?: Error;
} = {}): Storage {
  const createStorageTool: ICreateStorageTool = {
    execute: async (dataDir) => {
      if (options.createError !== undefined) {
        throw options.createError;
      }
      return {
        dataDir: dataDir.DirPath,
        database: `${dataDir.DirPath}/storage.sqlite`,
      };
    },
  };
  const databaseTool: IDatabaseTool = {
    open: () => {
      if (options.openError !== undefined) {
        throw options.openError;
      }
      return options.database ?? fakeDatabase().database;
    },
  };
  const migrationTool: IMigrationTool = {
    execute: options.migrate ?? (async () => undefined),
  };

  return new Storage(createStorageTool, databaseTool, migrationTool);
}

test("Storage инициализируется один раз, отдаёт БД и идемпотентно закрывается", async () => {
  const { database, closeCalls } = fakeDatabase();
  const storage = createStorage({ database });

  assert.throws(() => storage.getDatabase(), {
    message: "Database is not initialized or already closed",
  });

  await storage.initialize({ DirPath: "/tmp/data" });
  assert.equal(storage.getDatabase(), database);

  await assert.rejects(() => storage.initialize({ DirPath: "/tmp/data" }), {
    message: "Storage is already initialized",
  });

  storage.close();
  assert.equal(closeCalls(), 1);
  assert.throws(() => storage.getDatabase(), {
    message: "Database is not initialized or already closed",
  });

  storage.close();
  assert.equal(closeCalls(), 1);
});

test("Storage при ошибке миграции закрывает БД и пробрасывает исходную ошибку", async () => {
  const migrationError = new Error("migration failed");
  const closeError = new Error("close failed");
  const { database, closeCalls } = fakeDatabase(closeError);
  const storage = createStorage({
    database,
    migrate: async () => {
      throw migrationError;
    },
  });

  await assert.rejects(
    () => storage.initialize({ DirPath: "/tmp/data" }),
    (error: unknown) => error === migrationError,
  );
  assert.equal(closeCalls(), 1);
  assert.throws(() => storage.getDatabase(), {
    message: "Database is not initialized or already closed",
  });
});

test("Storage пробрасывает ошибки подготовки каталога и открытия БД", async () => {
  const createError = new Error("mkdir failed");
  const createStorageWithError = createStorage({ createError });
  await assert.rejects(
    () => createStorageWithError.initialize({ DirPath: "/tmp/data" }),
    (error: unknown) => error === createError,
  );
  assert.throws(() => createStorageWithError.getDatabase());

  const openError = new Error("open failed");
  const openStorageWithError = createStorage({ openError });
  await assert.rejects(
    () => openStorageWithError.initialize({ DirPath: "/tmp/data" }),
    (error: unknown) => error === openError,
  );
  assert.throws(() => openStorageWithError.getDatabase());
});

test("Storage очищает состояние закрытия даже при ошибке database.close", async () => {
  const closeError = new Error("close failed");
  const { database, closeCalls } = fakeDatabase(closeError);
  const storage = createStorage({ database });

  await storage.initialize({ DirPath: "/tmp/data" });

  assert.throws(() => storage.close(), (error: unknown) => error === closeError);
  assert.equal(closeCalls(), 1);
  assert.throws(() => storage.getDatabase(), {
    message: "Database is not initialized or already closed",
  });

  storage.close();
  assert.equal(closeCalls(), 1);
});
