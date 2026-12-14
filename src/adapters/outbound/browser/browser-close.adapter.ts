import { injectable } from "inversify";
import type { Browser } from "playwright";

import type { IBrowserCloseAdapter } from "../../../common/interfaces";

@injectable()
export class BrowserCloseAdapter implements IBrowserCloseAdapter {
  async execute(browser: Browser): Promise<void> {
    try {
      await browser.close();
    } catch {
      // Закрытие не должно маскировать исходную ошибку сценария.
    }
  }
}
