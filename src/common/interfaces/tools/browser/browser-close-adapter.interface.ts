import type { Browser } from "playwright";

export interface IBrowserCloseAdapter {
  execute(browser: Browser): Promise<void>;
}
