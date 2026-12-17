export type OrderMatchStatus = "ordered" | "canceled";

export interface IOrderMatch {
  searchId: number;
  position: number;
  status: OrderMatchStatus;
}
