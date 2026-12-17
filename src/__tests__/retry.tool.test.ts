import assert from "node:assert/strict";
import { test } from "node:test";

import { RetryTool } from "../common/tools/retry";

test("RetryTool возвращает результат без ретраев", async () => {
  const tool = new RetryTool();
  let retryableCalls = 0;

  const result = await tool.execute(
    async () => "ok",
    () => {
      retryableCalls += 1;
      return true;
    },
  );

  assert.equal(result, "ok");
  assert.equal(retryableCalls, 0);
});

test("RetryTool повторяет ретраебельную ошибку до успеха", async () => {
  const tool = new RetryTool();
  let calls = 0;

  const result = await tool.execute(
    async () => {
      calls += 1;
      if (calls < 3) {
        throw new Error("temporary");
      }
      return "done";
    },
    () => true,
    { baseDelayMs: 0, maxDelayMs: 0 },
  );

  assert.equal(result, "done");
  assert.equal(calls, 3);
});

test("RetryTool пробрасывает последнюю ошибку после исчерпания попыток", async () => {
  const tool = new RetryTool();
  let calls = 0;
  let retryableCalls = 0;
  const expected = new Error("last");

  await assert.rejects(
    () => tool.execute(
      async () => {
        calls += 1;
        throw calls === 3 ? expected : new Error("temporary");
      },
      () => {
        retryableCalls += 1;
        return true;
      },
      { attempts: 3, baseDelayMs: 0, maxDelayMs: 0 },
    ),
    (error: unknown) => error === expected,
  );

  assert.equal(calls, 3);
  assert.equal(retryableCalls, 2);
});

test("RetryTool не повторяет неретраебельную ошибку", async () => {
  const tool = new RetryTool();
  let calls = 0;

  await assert.rejects(
    () => tool.execute(
      async () => {
        calls += 1;
        throw new Error("fatal");
      },
      () => false,
      { attempts: 3, baseDelayMs: 0, maxDelayMs: 0 },
    ),
    /fatal/,
  );

  assert.equal(calls, 1);
});

test("RetryTool вызывает операцию один раз при attempts <= 1 и использует 3 попытки по умолчанию", async () => {
  const tool = new RetryTool();
  let singleCalls = 0;

  await assert.rejects(
    () => tool.execute(
      async () => {
        singleCalls += 1;
        throw new Error("one");
      },
      () => true,
      { attempts: 0, baseDelayMs: 0, maxDelayMs: 0 },
    ),
    /one/,
  );
  assert.equal(singleCalls, 1);

  let defaultCalls = 0;
  await assert.rejects(
    () => tool.execute(
      async () => {
        defaultCalls += 1;
        throw new Error("default");
      },
      () => true,
      { baseDelayMs: 0, maxDelayMs: 0 },
    ),
    /default/,
  );
  assert.equal(defaultCalls, 3);
});

test("RetryTool увеличивает задержку и ограничивает её maxDelayMs", async () => {
  const tool = new RetryTool();
  const originalSetTimeout = globalThis.setTimeout;
  const originalRandom = Math.random;
  const delays: number[] = [];

  globalThis.setTimeout = ((
    callback: (...args: unknown[]) => void,
    delay?: number,
    ...args: unknown[]
  ) => {
    delays.push(delay ?? 0);
    callback(...args);
    return {} as NodeJS.Timeout;
  }) as unknown as typeof setTimeout;
  Math.random = () => 0;

  try {
    await assert.rejects(
      () => tool.execute(
        async () => {
          throw new Error("fail");
        },
        () => true,
        { attempts: 4, baseDelayMs: 100, maxDelayMs: 250 },
      ),
      /fail/,
    );
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    Math.random = originalRandom;
  }

  assert.deepEqual(delays, [100, 200, 250]);
});
