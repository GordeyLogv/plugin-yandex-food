import { inject, injectable } from "inversify";

import type { INormalizedRequestHelper } from "./common/interfaces";

import type { CLI } from "./cli/cli.js";

import { TOKENS } from "./di/tokens.js";

@injectable()
export class Plugin {
  constructor(
    @inject(TOKENS.CLI) private readonly cli: CLI,
    @inject(TOKENS.NormalizedRequestHelper)
    private readonly normalizedRequestHelper: INormalizedRequestHelper,
  ) {}

  public async run(args: string[]): Promise<void> {
    const request = this.normalizedRequestHelper.execute(args);
    await this.cli.run(request.request);
  }
}
