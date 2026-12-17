import type { IOrderRecord } from "./order-record.interface.js";

export interface IOrderMatchRecord {
  searchId: number;
  position: number;
  status: "ordered" | "canceled";
  order: IOrderRecord;
}
