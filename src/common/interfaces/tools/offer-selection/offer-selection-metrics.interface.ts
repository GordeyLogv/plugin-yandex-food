export interface IOfferSelectionMetrics {
  price: number;
  scoringPrice: number;
  oldPrice: number | null;
  discountPercent: number;
  totalPrice: number;
  deliveryCost: number;
  weightGrams: number | null;
  proteins100: number | null;
  calories100: number | null;
  proteinsPortion: number | null;
  caloriesPortion: number | null;
  deliveryMinutes: number | null;
  rating: number | null;
  ratingCount: number | null;
}
