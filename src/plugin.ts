import { inject, injectable } from "inversify";

import type { INormalizedRequestHelper } from "./common/interfaces";

import type { CLI } from "./cli/cli.js";

import type { Storage } from "./storage";

import { TOKENS } from "./di/tokens.js";

@injectable()
export class Plugin {
  constructor(
    @inject(TOKENS.NormalizedRequestHelper)
    private readonly normalizedRequestHelper: INormalizedRequestHelper,
    @inject(TOKENS.Storage) private readonly storage: Storage,
    @inject(TOKENS.CLI) private readonly cli: CLI,
  ) {}

  public async run(args: string[]): Promise<void> {
    const { dataDir, request } = this.normalizedRequestHelper.execute(args);

    await this.storage.initialize(dataDir);

    let cliError: unknown;
    try {
      await this.cli.run(request);
    } catch (error) {
      cliError = error;
      throw error;
    } finally {
      try {
        this.storage.close();
      } catch (error) {
        if (cliError === undefined) {
          throw error;
        }
      }
    }
  }
}
