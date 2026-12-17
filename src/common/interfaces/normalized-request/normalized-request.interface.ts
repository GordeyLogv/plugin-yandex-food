import type {
  CommandEnum,
  OfferSelectionStrategyEnum,
  SearchStateEnum,
} from "../../enums";

export interface INormalizedRequest {
  dataDir: INormalizedDataDir;
  request: INormalizedCommand;
}

export interface INormalizedDataDir {
  DirPath: string;
}

export interface INormalizedProfileCommand {
  command: CommandEnum;
}

export interface INormalizedSearchCommand {
  command: CommandEnum;
  state: SearchStateEnum.Top;
  message: string;
  strategy: OfferSelectionStrategyEnum;
  address?: string;
}

export interface INormalizedSearchFeedbackCommand {
  command: CommandEnum;
  state: SearchStateEnum.Feedback;
  searchId: number;
  feedback: number;
}

export interface INormalizedSearchCartCommand {
  command: CommandEnum;
  state: SearchStateEnum.Cart;
  searchId: number;
}

export type INormalizedCommand =
  | INormalizedProfileCommand
  | INormalizedSearchCommand
  | INormalizedSearchFeedbackCommand
  | INormalizedSearchCartCommand;
