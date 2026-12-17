export interface IProfileLastOrder {
  placedAt: string;
  placeTitle: string;
  totalPrice: number | null;
  currencySign: string | null;
  items: string[];
}
