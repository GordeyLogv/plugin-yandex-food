import assert from "node:assert/strict";
import { test } from "node:test";

import { CommandAgregator } from "../adapters/inbound/command-agregator";

import type {
  CommandResult,
  ICommand,
  INormalizedCommand,
} from "../common/interfaces";

import { CommandEnum } from "../common/enums";

function request(command: CommandEnum, extra: Record<string, unknown> = {}): INormalizedCommand {
  return { command, ...extra } as unknown as INormalizedCommand;
}

test("CommandAgregator выбирает команду по command и передаёт ей запрос", async () => {
  const calls: string[] = [];
  const result = { searchId: 1, position: 2, status: "selected" } as CommandResult;
  const normalized = request(CommandEnum.Search, {
    state: "feedback",
    searchId: 1,
    feedback: 2,
  });
  const searchCommand: ICommand = {
    command: CommandEnum.Search,
    execute: async (received) => {
      calls.push("search");
      assert.equal(received, normalized);
      return result;
    },
  };
  const profileCommand: ICommand = {
    command: CommandEnum.Profile,
    execute: async () => {
      calls.push("profile");
      return result;
    },
  };

  const aggregator = new CommandAgregator([profileCommand, searchCommand]);
  const actual = await aggregator.execute(normalized);

  assert.equal(actual, result);
  assert.deepEqual(calls, ["search"]);
});

test("CommandAgregator бросает ошибку для незарегистрированной команды и пустого списка", async () => {
  const aggregator = new CommandAgregator([
    {
      command: CommandEnum.Search,
      execute: async () => {
        throw new Error("unexpected");
      },
    },
  ]);

  await assert.rejects(
    () => aggregator.execute(request(CommandEnum.Profile)),
    { message: "Command not registered: profile" },
  );

  const emptyAggregator = new CommandAgregator([]);
  await assert.rejects(
    () => emptyAggregator.execute(request(CommandEnum.Search)),
    { message: "Command not registered: search" },
  );
});
