import type { IProfileLastOrder } from "./profile-last-order.interface.js";
import type { IProfilePeriodStatistics } from "./profile-period-statistics.interface.js";
import type { IProfileSeries } from "./profile-series.interface.js";

export interface IProfileResult {
  periods: IProfilePeriodStatistics[];
  series: IProfileSeries;
  lastOrder: IProfileLastOrder | null;
}
