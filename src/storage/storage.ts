import { inject, injectable } from "inversify";

import type {
  ICreateStorageTool,
  IDatabaseTool,
  INormalizedDataDir,
  IStoragePaths,
} from "../common/interfaces";

import { TOKENS } from "../di/tokens.js";

@injectable()
export class Storage {
  constructor(
    @inject(TOKENS.CreateStorageTool)
    private readonly createStorageTool: ICreateStorageTool,
    @inject(TOKENS.DatabaseTool)
    private readonly databaseTool: IDatabaseTool,
  ) {}

  public async execute(dataDir: INormalizedDataDir): Promise<IStoragePaths> {
    const storage = await this.createStorageTool.execute(dataDir);
    const database = this.databaseTool.open(storage.database);

    try {
      return storage;
    } finally {
      database.close();
    }
  }
}
