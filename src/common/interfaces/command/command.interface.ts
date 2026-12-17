import type { CommandEnum } from "../../enums";
import type { INormalizedCommand } from "../normalized-request";
import type { CommandResult } from "./command-result.interface.js";

export interface ICommand {
  command: CommandEnum;

  execute(normalizedRequest: INormalizedCommand): Promise<CommandResult>;
}
