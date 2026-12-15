import { OfferSelectionStrategyEnum } from "../../enums";

export function mapOfferSelectionStrategy(
  value: string,
): OfferSelectionStrategyEnum {
  switch (value) {
    case OfferSelectionStrategyEnum.BestValue:
      return OfferSelectionStrategyEnum.BestValue;
    case OfferSelectionStrategyEnum.ProteinLight:
      return OfferSelectionStrategyEnum.ProteinLight;
    case OfferSelectionStrategyEnum.ProteinValue:
      return OfferSelectionStrategyEnum.ProteinValue;
    default:
      throw new Error(`Unknown strategy: ${value}`);
  }
}
