import { inject, injectable } from "inversify";

import type {
  INormalizedSearchFeedbackCommand,
  ISearchFeedbackResult,
  ISearchFeedbackService,
  ISearchResultRepository,
} from "../../../../common/interfaces";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchFeedbackService implements ISearchFeedbackService {
  constructor(
    @inject(TOKENS.SearchResultRepository)
    private readonly searchResultRepository: ISearchResultRepository,
  ) {}

  public async execute(
    normalizedRequest: INormalizedSearchFeedbackCommand,
  ): Promise<ISearchFeedbackResult> {
    await this.searchResultRepository.selectOffer(
      normalizedRequest.searchId,
      normalizedRequest.feedback,
    );

    return {
      searchId: normalizedRequest.searchId,
      position: normalizedRequest.feedback,
      status: "selected",
    };
  }
}
