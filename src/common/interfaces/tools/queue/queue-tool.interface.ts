export interface IQueueOptions {
  concurrency?: number;
  delayMs?: number;
}

export interface IQueueTool {
  execute<T>(
    tasks: ReadonlyArray<() => Promise<T>>,
    options?: IQueueOptions,
  ): Promise<PromiseSettledResult<T>[]>;
}
