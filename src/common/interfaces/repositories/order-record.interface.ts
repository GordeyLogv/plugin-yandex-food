export interface IOrderRecord {
  orderNumber: string;
  placedAt: string;
  totalPrice: number | null;
  currencySign: string | null;
  deliveryAddress: string | null;
  placeSlug: string | null;
  placeTitle: string;
}
