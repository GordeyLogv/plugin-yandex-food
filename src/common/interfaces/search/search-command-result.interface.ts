import type { ISearchCartResult } from "./search-cart-result.interface.js";
import type { ISearchFeedbackResult } from "./search-feedback-result.interface.js";
import type { ISearchResult } from "./search-result.interface.js";

export type SearchCommandResult =
  | ISearchResult
  | ISearchFeedbackResult
  | ISearchCartResult;
