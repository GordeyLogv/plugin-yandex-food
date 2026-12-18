import { inject, injectable } from "inversify";

import type {
  ICommand,
  INormalizedCommand,
  ISearchCartService,
  ISearchFeedbackService,
  ISearchTopService,
  SearchCommandResult,
} from "../../../../common/interfaces";

import { CommandEnum, SearchStateEnum } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchCommand implements ICommand {
  readonly command = CommandEnum.Search;

  constructor(
    @inject(TOKENS.SearchTopService)
    private readonly searchTopService: ISearchTopService,
    @inject(TOKENS.SearchFeedbackService)
    private readonly searchFeedbackService: ISearchFeedbackService,
    @inject(TOKENS.SearchCartService)
    private readonly searchCartService: ISearchCartService,
  ) {}

  async execute(
    normalizedRequest: INormalizedCommand,
  ): Promise<SearchCommandResult> {
    if (!("state" in normalizedRequest)) {
      throw new Error(
        `Search command requires a search request: ${normalizedRequest.command}`,
      );
    }

    switch (normalizedRequest.state) {
      case SearchStateEnum.Top:
        return this.searchTopService.execute(normalizedRequest);
      case SearchStateEnum.Feedback:
        return this.searchFeedbackService.execute(normalizedRequest);
      case SearchStateEnum.Cart:
        return this.searchCartService.execute(normalizedRequest);
      default:
        throw new Error(
          `Unknown search state: ${String((normalizedRequest as { state?: unknown }).state)}`,
        );
    }
  }
}
