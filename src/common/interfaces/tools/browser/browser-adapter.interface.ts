import type { Browser, Page } from "playwright";

export interface IBrowserAdapter {
  execute(): Promise<{ browser: Browser; page: Page }>;
}
