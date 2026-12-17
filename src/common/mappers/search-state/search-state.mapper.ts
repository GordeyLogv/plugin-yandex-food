import { SearchStateEnum } from "../../enums";

export function mapSearchState(value: string): SearchStateEnum {
  switch (value) {
    case SearchStateEnum.Top:
      return SearchStateEnum.Top;
    case SearchStateEnum.Feedback:
      return SearchStateEnum.Feedback;
    case SearchStateEnum.Cart:
      return SearchStateEnum.Cart;
    default:
      throw new Error(`Unknown state: ${value}`);
  }
}
