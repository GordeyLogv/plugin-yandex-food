import assert from "node:assert/strict";
import { test } from "node:test";

import { CLI } from "../cli/cli";

import type {
  CommandResult,
  ICommandAgregator,
  INormalizedCommand,
} from "../common/interfaces";

import { CommandEnum, SearchStateEnum } from "../common/enums";

function captureStdout<T>(run: () => Promise<T>): Promise<{ result: T; output: string }> {
  const originalWrite = process.stdout.write;
  let output = "";
  process.stdout.write = ((chunk: string | Uint8Array): boolean => {
    output += chunk.toString();
    return true;
  }) as typeof process.stdout.write;

  return run()
    .then((result) => ({ result, output }))
    .finally(() => {
      process.stdout.write = originalWrite;
    });
}

test("CLI пишет результат агрегатора одной JSON-строкой в stdout", async () => {
  const request: INormalizedCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Feedback,
    searchId: 7,
    feedback: 2,
  };
  const result = {
    searchId: 7,
    position: 2,
    status: "selected",
  } as CommandResult;
  const aggregator: ICommandAgregator = {
    execute: async (received) => {
      assert.equal(received, request);
      return result;
    },
  };
  const cli = new CLI(aggregator);

  const { output } = await captureStdout(() => cli.run(request));

  assert.equal(output, `${JSON.stringify(result)}\n`);
});

test("CLI пробрасывает ошибку агрегатора и ничего не пишет в stdout", async () => {
  const error = new Error("failed");
  const aggregator: ICommandAgregator = {
    execute: async () => {
      throw error;
    },
  };
  const cli = new CLI(aggregator);
  const request: INormalizedCommand = {
    command: CommandEnum.Profile,
  };

  let captured = "";
  const previous = (() => {
    const originalWrite = process.stdout.write;
    process.stdout.write = ((chunk: string | Uint8Array): boolean => {
      captured += chunk.toString();
      return true;
    }) as typeof process.stdout.write;
    return originalWrite;
  })();

  try {
    await assert.rejects(
      () => cli.run(request),
      (received: unknown) => received === error,
    );
  } finally {
    process.stdout.write = previous;
  }

  assert.equal(captured, "");
});
