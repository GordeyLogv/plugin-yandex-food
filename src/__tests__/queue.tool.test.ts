import assert from "node:assert/strict";
import { test } from "node:test";

import { QueueTool } from "../common/tools/queue";

function tick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

test("QueueTool возвращает пустой массив для пустого списка задач", async () => {
  const tool = new QueueTool();

  assert.deepEqual(await tool.execute([]), []);
});

test("QueueTool сохраняет порядок результатов, выполняет задачи один раз и изолирует ошибки", async () => {
  const tool = new QueueTool();
  const calls = [0, 0, 0];
  const reason = new Error("bad task");

  const results = await tool.execute(
    [
      async () => {
        calls[0] += 1;
        return 1;
      },
      async () => {
        calls[1] += 1;
        throw reason;
      },
      async () => {
        calls[2] += 1;
        return 3;
      },
    ],
    { concurrency: 2, delayMs: 0 },
  );

  assert.deepEqual(calls, [1, 1, 1]);
  assert.equal(results.length, 3);
  assert.deepEqual(results[0], { status: "fulfilled", value: 1 });
  assert.equal(results[1]?.status, "rejected");
  if (results[1]?.status === "rejected") {
    assert.equal(results[1].reason, reason);
  }
  assert.deepEqual(results[2], { status: "fulfilled", value: 3 });
});

test("QueueTool по умолчанию выполняет не более трёх задач одновременно", async () => {
  const tool = new QueueTool();
  const releases: Array<() => void> = [];
  let active = 0;
  let maxActive = 0;

  const tasks = Array.from({ length: 4 }, (_, index) => async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);

    return new Promise<number>((resolve) => {
      releases[index] = () => {
        active -= 1;
        resolve(index);
      };
    });
  });

  const pending = tool.execute(tasks, { delayMs: 0 });
  await tick();

  assert.equal(maxActive, 3);
  assert.equal(releases.length, 3);

  releases[0]?.();
  await tick();
  assert.equal(maxActive, 3);
  assert.equal(releases.length, 4);

  releases[1]?.();
  releases[2]?.();
  releases[3]?.();

  const results = await pending;
  assert.deepEqual(
    results.map((result) => result.status),
    ["fulfilled", "fulfilled", "fulfilled", "fulfilled"],
  );
  assert.equal(maxActive, 3);
});

test("QueueTool трактует concurrency меньше 1 как 1", async () => {
  const tool = new QueueTool();
  const releases: Array<() => void> = [];
  let active = 0;
  let maxActive = 0;

  const tasks = Array.from({ length: 2 }, (_, index) => async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);

    return new Promise<number>((resolve) => {
      releases[index] = () => {
        active -= 1;
        resolve(index);
      };
    });
  });

  const pending = tool.execute(tasks, { concurrency: 0, delayMs: 0 });
  await tick();

  assert.equal(maxActive, 1);
  assert.equal(releases.length, 1);

  releases[0]?.();
  await tick();
  assert.equal(maxActive, 1);
  assert.equal(releases.length, 2);

  releases[1]?.();
  await pending;

  assert.equal(maxActive, 1);
});
