import { inject, injectable } from "inversify";

import type { ICommandAgregator, INormalizedRequest } from "../common/interfaces";

import { TOKENS } from "../di/tokens.js";

@injectable()
export class CLI {
  constructor(
    @inject(TOKENS.CommandAgregator)
    private readonly commandAgregator: ICommandAgregator,
  ) {}

  public async run(request: INormalizedRequest): Promise<void> {
    const result = await this.commandAgregator.execute(request);

    process.stdout.write(JSON.stringify(result) + "\n");

    process.exitCode = result.succes ? 0 : 1;
  }
}
