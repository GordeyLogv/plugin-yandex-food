import type { Page } from "playwright";

import type { IRetryOptions, IRetryTool } from "../common/interfaces";

export interface IFakePageCall {
  method: "get" | "post";
  url: string;
  options: unknown;
}

export interface IFakePageResponse {
  status: number;
  body?: unknown;
  jsonError?: Error;
}

export function createFakePage(
  handler: (
    call: IFakePageCall,
  ) => IFakePageResponse | Promise<IFakePageResponse>,
): { page: Page; calls: IFakePageCall[] } {
  const calls: IFakePageCall[] = [];

  const run = async (
    method: IFakePageCall["method"],
    url: string,
    options: unknown,
  ): Promise<{ status(): number; json(): Promise<unknown> }> => {
    const call: IFakePageCall = { method, url, options };
    calls.push(call);
    const response = await handler(call);

    return {
      status: () => response.status,
      json: async () => {
        if (response.jsonError !== undefined) {
          throw response.jsonError;
        }
        return response.body;
      },
    };
  };

  const page = {
    request: {
      get: async (url: string, options?: unknown) =>
        run("get", url, options),
      post: async (url: string, options?: unknown) =>
        run("post", url, options),
    },
  } as unknown as Page;

  return { page, calls };
}

export function createRetryToolStub(attempts = 3): IRetryTool {
  return {
    async execute<T>(
      operation: () => Promise<T>,
      isRetryable: (error: unknown) => boolean,
      _options?: IRetryOptions,
    ): Promise<T> {
      let attempt = 1;
      for (;;) {
        try {
          return await operation();
        } catch (error) {
          if (attempt >= attempts || !isRetryable(error)) {
            throw error;
          }
          attempt += 1;
        }
      }
    },
  };
}
