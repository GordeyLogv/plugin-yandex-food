export interface IRetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

export interface IRetryTool {
  execute<T>(
    operation: () => Promise<T>,
    isRetryable: (error: unknown) => boolean,
    options?: IRetryOptions,
  ): Promise<T>;
}
