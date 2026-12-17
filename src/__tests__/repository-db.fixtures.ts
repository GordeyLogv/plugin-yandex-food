import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { IDatabase } from "../common/interfaces";
import { DatabaseTool, MigrationTool } from "../common/tools/storage";

export interface IRepositoryTestDatabase {
  database: IDatabase;
  close(): void;
}

export async function openRepositoryDatabase(t: {
  after(fn: () => void | Promise<void>): void;
}): Promise<IRepositoryTestDatabase> {
  const root = await mkdtemp(join(tmpdir(), "yandex-food-repository-test-"));
  let opened: ReturnType<DatabaseTool["open"]> | null = null;
  let closed = false;

  const close = (): void => {
    if (closed || opened === null) {
      return;
    }
    closed = true;
    opened.close();
  };

  t.after(async () => {
    close();
    await rm(root, { recursive: true, force: true });
  });

  opened = new DatabaseTool().open(join(root, "storage.sqlite"));

  try {
    await new MigrationTool().execute(opened);
  } catch (error) {
    close();
    throw error;
  }

  return { database: opened, close };
}
