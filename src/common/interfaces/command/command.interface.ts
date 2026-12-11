import { CommandEnum } from "../../enums";
import { INormalizedRequest } from "../normalized-request";

export interface ICommand {
  command: CommandEnum;

  execute(normalizedRequest: INormalizedRequest): Promise<string>;
}
