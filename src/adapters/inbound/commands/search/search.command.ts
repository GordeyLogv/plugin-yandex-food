import { injectable } from "inversify";

import type {
  ICommand,
  INormalizedRequest,
} from "../../../../common/interfaces";

import { CommandEnum } from "../../../../common/enums";

@injectable()
export class SearchCommand implements ICommand {
  readonly command = CommandEnum.Search;

  async execute(_normalizedRequest: INormalizedRequest): Promise<string> {
    throw new Error("Search command is not implemented");
  }
}
