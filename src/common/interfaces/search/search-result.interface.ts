import type { ISearchCompactResult } from "./search-compact-result.interface.js";

export interface ISearchResult extends ISearchCompactResult {
  searchId: number;
}
