export interface IProfileStatisticsRow {
  status: "ordered" | "canceled";
  orderNumber: string;
  placedAt: string;
  totalPrice: number | null;
  currencySign: string | null;
  deliveryAddress: string | null;
  strategy: string;
  placeSlug: string;
  placeTitle: string;
  itemTitle: string;
  primaryCategory: string | null;
  weightGrams: number | null;
  calories: number | null;
  proteins: number | null;
  fats: number | null;
  carbohydrates: number | null;
  isEstimated: boolean | null;
}
