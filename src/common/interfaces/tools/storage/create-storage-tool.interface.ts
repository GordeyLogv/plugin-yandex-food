import type { INormalizedDataDir } from "../../normalized-request";

import type { IStoragePaths } from "./storage-paths.interface.js";

export interface ICreateStorageTool {
  execute(dataDir: INormalizedDataDir): Promise<IStoragePaths>;
}
