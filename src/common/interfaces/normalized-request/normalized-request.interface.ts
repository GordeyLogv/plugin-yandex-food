import type { CommandEnum, OfferSelectionStrategyEnum } from "../../enums";

export interface INormalizedRequest {
  dataDir: INormalizedDataDir;
  request: INormalizedCommand;
}

export interface INormalizedDataDir {
  DirPath: string;
}

export interface INormalizedCommand {
  command: CommandEnum;
  message: string;
  strategy: OfferSelectionStrategyEnum;
  address?: string;
}
