import assert from "node:assert/strict";
import { test } from "node:test";

import { ProfileCommand } from "../adapters/inbound/commands/profile";
import { SearchCommand } from "../adapters/inbound/commands/search";

import type {
  INormalizedCommand,
  ISearchCartResult,
  ISearchCartService,
  ISearchFeedbackResult,
  ISearchFeedbackService,
  ISearchResult,
  ISearchTopService,
  IProfileService,
  ProfileCommandResult,
} from "../common/interfaces";

import {
  CommandEnum,
  OfferSelectionStrategyEnum,
  SearchStateEnum,
} from "../common/enums";

function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

function searchResult(): ISearchResult {
  return {
    query: "пицца",
    address: "Москва",
    strategy: OfferSelectionStrategyEnum.BestValue,
    summary: {
      found: 0,
      places: 0,
      rejected: 0,
      reasons: [],
      considered: 0,
      topCount: 0,
    },
    offers: [],
    searchId: 1,
  };
}

test("SearchCommand маршрутизирует top, feedback и cart в соответствующие сервисы", async () => {
  const calls: string[] = [];
  const topRequest: INormalizedCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Top,
    message: "пицца",
    strategy: OfferSelectionStrategyEnum.BestValue,
  };
  const feedbackRequest: INormalizedCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Feedback,
    searchId: 7,
    feedback: 2,
  };
  const cartRequest: INormalizedCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Cart,
    searchId: 7,
  };
  const topResult = searchResult();
  const feedbackResult: ISearchFeedbackResult = {
    searchId: 7,
    position: 2,
    status: "selected",
  };
  const cartResult: ISearchCartResult = {
    searchId: 7,
    position: 2,
    status: "in_cart",
    message: "ok",
  };

  const topService: ISearchTopService = {
    execute: async (received) => {
      calls.push("top");
      assert.equal(received, topRequest);
      return topResult;
    },
  };
  const feedbackService: ISearchFeedbackService = {
    execute: async (received) => {
      calls.push("feedback");
      assert.equal(received, feedbackRequest);
      return feedbackResult;
    },
  };
  const cartService: ISearchCartService = {
    execute: async (received) => {
      calls.push("cart");
      assert.equal(received, cartRequest);
      return cartResult;
    },
  };

  const command = new SearchCommand(topService, feedbackService, cartService);

  assert.equal(command.command, CommandEnum.Search);
  assert.equal(await command.execute(topRequest), topResult);
  assert.equal(await command.execute(feedbackRequest), feedbackResult);
  assert.equal(await command.execute(cartRequest), cartResult);
  assert.deepEqual(calls, ["top", "feedback", "cart"]);
});

test("SearchCommand отклоняет profile-запрос и неизвестное состояние", async () => {
  const command = new SearchCommand(
    { execute: async () => unexpected("top") },
    { execute: async () => unexpected("feedback") },
    { execute: async () => unexpected("cart") },
  );

  await assert.rejects(
    () => command.execute({ command: CommandEnum.Profile }),
    {
      message: "Search command requires a search request: profile",
    },
  );

  const unknownStateRequest = {
    command: CommandEnum.Search,
    state: "weird",
  } as unknown as INormalizedCommand;

  await assert.rejects(
    () => command.execute(unknownStateRequest),
    { message: "Unknown search state: weird" },
  );
});

test("ProfileCommand всегда вызывает ProfileService.execute", async () => {
  let calls = 0;
  const result: ProfileCommandResult = {
    periods: [],
    series: { current: 0, best: 0 },
    lastOrder: null,
  };
  const service: IProfileService = {
    execute: async () => {
      calls += 1;
      return result;
    },
  };
  const command = new ProfileCommand(service);

  assert.equal(command.command, CommandEnum.Profile);
  assert.equal(await command.execute(), result);
  assert.equal(calls, 1);
});
