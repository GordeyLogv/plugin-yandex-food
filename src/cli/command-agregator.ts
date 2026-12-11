import { injectable, multiInject, optional } from "inversify";

import type {
  ICommand,
  ICommandAgregator,
  INormalizedRequest,
} from "../common/interfaces";

import { TOKENS } from "../di/tokens.js";

@injectable()
export class CommandAgregator implements ICommandAgregator {
  constructor(
    @multiInject(TOKENS.Commands)
    @optional()
    private readonly commands: ICommand[],
  ) {}

  execute(_request: INormalizedRequest): Promise<string> {
    throw new Error("Command selection is not implemented");
  }
}
