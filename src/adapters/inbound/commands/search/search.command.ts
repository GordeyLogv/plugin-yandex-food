import { inject, injectable } from "inversify";

import type {
  ICommand,
  INormalizedCommand,
  ISearchService,
} from "../../../../common/interfaces";

import { CommandEnum } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchCommand implements ICommand {
  readonly command = CommandEnum.Search;

  constructor(
    @inject(TOKENS.SearchService)
    private readonly searchService: ISearchService,
  ) {}

  async execute(normalizedRequest: INormalizedCommand): Promise<string> {
    return this.searchService.execute(normalizedRequest);
  }
}
