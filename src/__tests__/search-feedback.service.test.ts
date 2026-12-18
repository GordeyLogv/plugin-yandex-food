import assert from "node:assert/strict";
import { test } from "node:test";

import { SearchFeedbackService } from "../adapters/inbound/services/search-feedback";

import type {
  INormalizedSearchFeedbackCommand,
  ISearchResultRepository,
} from "../common/interfaces";

import { CommandEnum, SearchStateEnum } from "../common/enums";

function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

function createSearchResultRepository(
  handlers: Partial<ISearchResultRepository>,
): ISearchResultRepository {
  return {
    create:
      handlers.create ?? (async () => unexpected("create")),
    updateStatus:
      handlers.updateStatus ?? (async () => unexpected("updateStatus")),
    selectOffer:
      handlers.selectOffer ?? (async () => unexpected("selectOffer")),
    getOfferForCart:
      handlers.getOfferForCart ??
      (async () => unexpected("getOfferForCart")),
    getInCartOffers:
      handlers.getInCartOffers ??
      (async () => unexpected("getInCartOffers")),
    saveOrderMatches:
      handlers.saveOrderMatches ??
      (async () => unexpected("saveOrderMatches")),
    getProfileStatisticsData:
      handlers.getProfileStatisticsData ??
      (async () => unexpected("getProfileStatisticsData")),
  };
}

test("SearchFeedbackService выбирает оффер и возвращает статус selected", async () => {
  let calls = 0;
  const repository = createSearchResultRepository({
    selectOffer: async (searchId, position) => {
      calls += 1;
      assert.equal(searchId, 7);
      assert.equal(position, 2);
    },
  });

  const service = new SearchFeedbackService(repository);
  const normalizedRequest: INormalizedSearchFeedbackCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Feedback,
    searchId: 7,
    feedback: 2,
  };

  const actual = await service.execute(normalizedRequest);

  assert.deepEqual(actual, {
    searchId: 7,
    position: 2,
    status: "selected",
  });
  assert.equal(calls, 1);
});

test("SearchFeedbackService пробрасывает ошибку выбора оффера", async () => {
  let calls = 0;
  const selectError = new Error("select failed");
  const repository = createSearchResultRepository({
    selectOffer: async () => {
      calls += 1;
      throw selectError;
    },
  });

  const service = new SearchFeedbackService(repository);
  const normalizedRequest: INormalizedSearchFeedbackCommand = {
    command: CommandEnum.Search,
    state: SearchStateEnum.Feedback,
    searchId: 7,
    feedback: 2,
  };

  await assert.rejects(
    () => service.execute(normalizedRequest),
    (error: unknown) => error === selectError,
  );
  assert.equal(calls, 1);
});
