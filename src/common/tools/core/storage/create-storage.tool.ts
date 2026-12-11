import { injectable } from "inversify";

import { mkdir, realpath } from "node:fs/promises";
import { join } from "node:path";

import type {
  ICreateStorageTool,
  INormalizedDataDir,
  IStoragePaths,
} from "../../../interfaces";

@injectable()
export class CreateStorageTool implements ICreateStorageTool {
  public async execute(dataDir: INormalizedDataDir): Promise<IStoragePaths> {
    await mkdir(dataDir.DirPath, { recursive: true });
    const absoluteDataDir = await realpath(dataDir.DirPath);

    return {
      dataDir: absoluteDataDir,
      database: join(absoluteDataDir, "storage.sqlite"),
    };
  }
}
