import type { ISearchCompactItem } from "./search-compact-item.interface.js";
import type { ISearchCompactMetrics } from "./search-compact-metrics.interface.js";
import type { ISearchCompactPlace } from "./search-compact-place.interface.js";

export interface ISearchCompactOffer {
  place: ISearchCompactPlace;
  item: ISearchCompactItem;
  metrics: ISearchCompactMetrics;
}
