import type { Cookie } from "playwright";

export interface IYandexFoodAuthState {
  cookies: Cookie[];
  origins: {
    origin: string;
    localStorage: { name: string; value: string }[];
  }[];
}
