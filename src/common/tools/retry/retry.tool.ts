import { injectable } from "inversify";

import type { IRetryOptions, IRetryTool } from "../../interfaces";

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 300;
const DEFAULT_MAX_DELAY_MS = 3_000;

@injectable()
export class RetryTool implements IRetryTool {
  public async execute<T>(
    operation: () => Promise<T>,
    isRetryable: (error: unknown) => boolean,
    options?: IRetryOptions,
  ): Promise<T> {
    const attempts = options?.attempts ?? DEFAULT_ATTEMPTS;
    const baseDelayMs = options?.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
    const maxDelayMs = options?.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
    let delayMs = baseDelayMs;

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        if (attempt >= attempts || !isRetryable(error)) {
          throw error;
        }

        await this.sleep(this.withJitter(delayMs, maxDelayMs));
        delayMs = Math.min(delayMs * 2, maxDelayMs);
      }
    }
  }

  private withJitter(delayMs: number, maxDelayMs: number): number {
    const jitter = Math.floor(Math.random() * (delayMs / 2));

    return Math.min(delayMs + jitter, maxDelayMs);
  }

  private async sleep(delayMs: number): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  }
}
