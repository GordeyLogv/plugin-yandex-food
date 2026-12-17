import type { IProfileResult } from "../../profile";
import type { IProfileStatisticsRow } from "../../repositories";

export interface IProfileStatisticsTool {
  execute(rows: IProfileStatisticsRow[], now: Date): IProfileResult;
}
