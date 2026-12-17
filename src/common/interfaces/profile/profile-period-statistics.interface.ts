export type ProfilePeriodKey = "24h" | "72h" | "7d" | "30d";

export interface IProfilePeriodStatistics {
  key: ProfilePeriodKey;
  orderedCount: number;
  canceledCount: number;
  cancelRate: number | null;
  totalSpent: number;
  currencySign: string | null;
  calories: number | null;
  proteins: number | null;
  fats: number | null;
  carbohydrates: number | null;
  nutritionCounted: number;
  estimatedShare: number | null;
  favoriteStrategy: string[];
  favoriteAddress: string[];
  favoritePlace: string[];
  favoriteItem: string[];
  favoriteCategory: string[];
}
