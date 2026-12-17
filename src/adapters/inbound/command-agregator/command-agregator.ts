import { injectable, multiInject, optional } from "inversify";

import type {
  ICommand,
  ICommandAgregator,
  INormalizedCommand,
  ISearchCompactResult,
} from "../../../common/interfaces";

import { TOKENS } from "../../../di/tokens.js";

@injectable()
export class CommandAgregator implements ICommandAgregator {
  constructor(
    @multiInject(TOKENS.Commands)
    @optional()
    private readonly commands: ICommand[],
  ) {}

  async execute(
    normalizedRequest: INormalizedCommand,
  ): Promise<ISearchCompactResult> {
    const command = this.commands.find(
      (item) => item.command === normalizedRequest.command,
    );

    if (!command) {
      throw new Error(`Command not registered: ${normalizedRequest.command}`);
    }

    return command.execute(normalizedRequest);
  }
}
