import type { CommandEnum } from "../../enums";
import type { INormalizedCommand } from "../normalized-request";

export interface ICommand {
  command: CommandEnum;

  execute(normalizedRequest: INormalizedCommand): Promise<string>;
}
