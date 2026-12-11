import { inject, injectable } from "inversify";

import type { ICommandAgregator, INormalizedCommand } from "../common/interfaces";

import { TOKENS } from "../di/tokens.js";

@injectable()
export class CLI {
  constructor(
    @inject(TOKENS.CommandAgregator)
    private readonly commandAgregator: ICommandAgregator,
  ) {}

  public async run(request: INormalizedCommand): Promise<void> {
    const result = await this.commandAgregator.execute(request);

    process.stdout.write(JSON.stringify(result) + "\n");

    process.exitCode = result.succes ? 0 : 1;
  }
}
