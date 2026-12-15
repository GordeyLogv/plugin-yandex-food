import { injectable } from "inversify";

import type { IQueueOptions, IQueueTool } from "../../interfaces";

const DEFAULT_CONCURRENCY = 3;
const DEFAULT_DELAY_MS = 150;

@injectable()
export class QueueTool implements IQueueTool {
  public async execute<T>(
    tasks: ReadonlyArray<() => Promise<T>>,
    options?: IQueueOptions,
  ): Promise<PromiseSettledResult<T>[]> {
    const concurrency = Math.max(
      1,
      options?.concurrency ?? DEFAULT_CONCURRENCY,
    );
    const delayMs = options?.delayMs ?? DEFAULT_DELAY_MS;
    const results: PromiseSettledResult<T>[] = new Array(tasks.length);
    let cursor = 0;

    const worker = async (): Promise<void> => {
      while (cursor < tasks.length) {
        const index = cursor;
        cursor += 1;

        if (index > 0 && delayMs > 0) {
          await this.sleep(delayMs);
        }

        const task = tasks[index];

        if (task === undefined) {
          continue;
        }

        try {
          results[index] = { status: "fulfilled", value: await task() };
        } catch (reason) {
          results[index] = { status: "rejected", reason };
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(concurrency, tasks.length) },
      () => worker(),
    );
    await Promise.all(workers);

    return results;
  }

  private async sleep(delayMs: number): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  }
}
