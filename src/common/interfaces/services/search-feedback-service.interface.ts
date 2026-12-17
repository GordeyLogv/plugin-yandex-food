import type { INormalizedSearchFeedbackCommand } from "../normalized-request";
import type { ISearchFeedbackResult } from "../search";

export interface ISearchFeedbackService {
  execute(
    normalizedRequest: INormalizedSearchFeedbackCommand,
  ): Promise<ISearchFeedbackResult>;
}
