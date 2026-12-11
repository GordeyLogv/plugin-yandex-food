import type { CommandEnum } from "../../enums";

export interface INormalizedRequest {
  command: CommandEnum;
  message: string;
}
