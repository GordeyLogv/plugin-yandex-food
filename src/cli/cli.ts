import { inject, injectable } from "inversify";

import type { ICommandAgregator, INormalizedRequestHelper } from "../common/interfaces";

import { TOKENS } from "../di/tokens.js";

@injectable()
export class CLI {
  constructor(
    @inject(TOKENS.CommandAgregator)
    private readonly commandAgregator: ICommandAgregator,
    @inject(TOKENS.NormalizedRequestHelper)
    private readonly normalizedRequestHelper: INormalizedRequestHelper,
  ) {}

  public async run(args: string[]): Promise<void> {
    const normalizedRequest = this.normalizedRequestHelper.execute(args);

    const result = await this.commandAgregator.execute(normalizedRequest);

    process.stdout.write(JSON.stringify(result) + "\n");

    process.exitCode = result.succes ? 0 : 1;
  }
}
