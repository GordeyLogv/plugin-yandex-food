import assert from "node:assert/strict";
import { test } from "node:test";

import type { CLI } from "../cli/cli";
import type {
  INormalizedRequest,
  INormalizedRequestHelper,
} from "../common/interfaces";
import { CommandEnum } from "../common/enums";
import { Plugin } from "../plugin";
import type { Storage } from "../storage";

function normalizedRequest(): INormalizedRequest {
  return {
    dataDir: { DirPath: "/tmp/data" },
    request: { command: CommandEnum.Profile },
  };
}

function createPlugin(options: {
  calls: string[];
  normalize?: () => INormalizedRequest;
  initialize?: () => Promise<void>;
  run?: () => Promise<void>;
  close?: () => void;
}): Plugin {
  const helper: INormalizedRequestHelper = {
    execute: () => {
      options.calls.push("normalize");
      return options.normalize?.() ?? normalizedRequest();
    },
  };
  const storage = {
    initialize: async () => {
      options.calls.push("initialize");
      await options.initialize?.();
    },
    close: () => {
      options.calls.push("close");
      options.close?.();
    },
  } as unknown as Storage;
  const cli = {
    run: async () => {
      options.calls.push("cli");
      await options.run?.();
    },
  } as unknown as CLI;

  return new Plugin(helper, storage, cli);
}

test("Plugin выполняет normalize → initialize → CLI → close", async () => {
  const calls: string[] = [];
  const plugin = createPlugin({ calls });

  await plugin.run(["--data", "/tmp/data", "--query", "profile"]);

  assert.deepEqual(calls, ["normalize", "initialize", "cli", "close"]);
});

test("Plugin не открывает Storage при ошибке нормализации", async () => {
  const calls: string[] = [];
  const normalizeError = new Error("normalize failed");
  const plugin = createPlugin({
    calls,
    normalize: () => {
      throw normalizeError;
    },
  });

  await assert.rejects(
    () => plugin.run(["--query", "profile"]),
    (error: unknown) => error === normalizeError,
  );
  assert.deepEqual(calls, ["normalize"]);
});

test("Plugin не вызывает CLI и close при ошибке инициализации", async () => {
  const calls: string[] = [];
  const initError = new Error("init failed");
  const plugin = createPlugin({
    calls,
    initialize: async () => {
      throw initError;
    },
  });

  await assert.rejects(
    () => plugin.run(["--data", "/tmp/data", "--query", "profile"]),
    (error: unknown) => error === initError,
  );
  assert.deepEqual(calls, ["normalize", "initialize"]);
});

test("Plugin закрывает Storage при ошибке CLI и пробрасывает ошибку CLI", async () => {
  const calls: string[] = [];
  const cliError = new Error("cli failed");
  const plugin = createPlugin({
    calls,
    run: async () => {
      throw cliError;
    },
  });

  await assert.rejects(
    () => plugin.run(["--data", "/tmp/data", "--query", "profile"]),
    (error: unknown) => error === cliError,
  );
  assert.deepEqual(calls, ["normalize", "initialize", "cli", "close"]);
});

test("Plugin не маскирует ошибку CLI ошибкой закрытия и пробрасывает ошибку close без ошибки CLI", async () => {
  const calls: string[] = [];
  const cliError = new Error("cli failed");
  const closeError = new Error("close failed");
  const plugin = createPlugin({
    calls,
    run: async () => {
      throw cliError;
    },
    close: () => {
      throw closeError;
    },
  });

  await assert.rejects(
    () => plugin.run(["--data", "/tmp/data", "--query", "profile"]),
    (error: unknown) => error === cliError,
  );
  assert.deepEqual(calls, ["normalize", "initialize", "cli", "close"]);

  const successCloseCalls: string[] = [];
  const successPlugin = createPlugin({
    calls: successCloseCalls,
    close: () => {
      throw closeError;
    },
  });

  await assert.rejects(
    () => successPlugin.run(["--data", "/tmp/data", "--query", "profile"]),
    (error: unknown) => error === closeError,
  );
  assert.deepEqual(successCloseCalls, [
    "normalize",
    "initialize",
    "cli",
    "close",
  ]);
});
