import type {
  ISearchCompactResult,
  ISearchCompactResultInput,
} from "../search";

export interface ISearchCompactResultMapper {
  map(input: ISearchCompactResultInput): ISearchCompactResult;
}
