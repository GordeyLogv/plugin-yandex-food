import type { CommandEnum } from "../../enums";
import type { INormalizedCommand } from "../normalized-request";
import type { ISearchCompactResult } from "../search";

export interface ICommand {
  command: CommandEnum;

  execute(normalizedRequest: INormalizedCommand): Promise<ISearchCompactResult>;
}
