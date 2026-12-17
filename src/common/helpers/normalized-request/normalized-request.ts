import { injectable } from "inversify";

import { parseArgs } from "node:util";

import type {
  INormalizedRequest,
  INormalizedRequestHelper,
} from "../../interfaces";

import { mapCommand, mapOfferSelectionStrategy, mapSearchState } from "../../mappers";

import {
  CommandEnum,
  OfferSelectionStrategyEnum,
  SearchStateEnum,
} from "../../enums";

@injectable()
export class NormalizedRequestHelper implements INormalizedRequestHelper {
  execute(request: string[]): INormalizedRequest {
    const { values } = parseArgs({
      args: request,
      options: {
        data: { type: "string" },
        query: { type: "string" },
        message: { type: "string" },
        strategy: { type: "string" },
        address: { type: "string" },
        state: { type: "string" },
        "search-id": { type: "string" },
        feedback: { type: "string" },
      },
      strict: true,
    });

    if (!values.data?.trim()) {
      throw new Error("The --data argument is required");
    }

    if (!values.query?.trim()) {
      throw new Error("The --query argument is required");
    }

    const command = mapCommand(values.query);

    if (command === CommandEnum.Profile) {
      if (
        values.message?.trim() ||
        values.strategy?.trim() ||
        values.address?.trim() ||
        values.state?.trim() ||
        values["search-id"]?.trim() ||
        values.feedback?.trim()
      ) {
        throw new Error(
          "The --message, --strategy, --address, --state, --search-id and --feedback arguments are not allowed with --query profile",
        );
      }

      return {
        dataDir: { DirPath: values.data },
        request: { command: CommandEnum.Profile },
      };
    }

    const stateValue = values.state?.trim();
    const state =
      stateValue === undefined || stateValue === ""
        ? SearchStateEnum.Top
        : mapSearchState(stateValue);

    if (state === SearchStateEnum.Feedback) {
      if (
        values.message?.trim() ||
        values.strategy?.trim() ||
        values.address?.trim()
      ) {
        throw new Error(
          "The --message, --strategy and --address arguments are not allowed with --state feedback",
        );
      }

      const searchId = this.parseSearchId(
        values["search-id"],
        SearchStateEnum.Feedback,
      );

      const feedbackValue = values.feedback?.trim();
      if (!feedbackValue) {
        throw new Error(
          "The --feedback argument is required with --state feedback",
        );
      }
      const feedback = Number(feedbackValue);
      if (!Number.isInteger(feedback) || feedback < 1 || feedback > 5) {
        throw new Error(
          "The --feedback argument must be an integer from 1 to 5",
        );
      }

      return {
        dataDir: { DirPath: values.data },
        request: {
          command,
          state: SearchStateEnum.Feedback,
          searchId,
          feedback,
        },
      };
    }

    if (state === SearchStateEnum.Cart) {
      if (
        values.message?.trim() ||
        values.strategy?.trim() ||
        values.address?.trim() ||
        values.feedback?.trim()
      ) {
        throw new Error(
          "The --message, --strategy, --address and --feedback arguments are not allowed with --state cart",
        );
      }

      return {
        dataDir: { DirPath: values.data },
        request: {
          command,
          state: SearchStateEnum.Cart,
          searchId: this.parseSearchId(
            values["search-id"],
            SearchStateEnum.Cart,
          ),
        },
      };
    }

    if (!values.message?.trim()) {
      throw new Error("The --message argument is required");
    }

    if (values["search-id"]?.trim()) {
      throw new Error(
        "The --search-id argument is allowed only with --state feedback or --state cart",
      );
    }

    if (values.feedback?.trim()) {
      throw new Error(
        "The --feedback argument is allowed only with --state feedback",
      );
    }

    const address = values.address?.trim();
    const strategy = values.strategy?.trim();

    return {
      dataDir: { DirPath: values.data },
      request: {
        command,
        state: SearchStateEnum.Top,
        message: values.message,
        strategy: mapOfferSelectionStrategy(
          strategy === undefined || strategy === ""
            ? OfferSelectionStrategyEnum.BestValue
            : strategy,
        ),
        ...(address === undefined || address === "" ? {} : { address }),
      },
    };
  }

  private parseSearchId(
    value: string | undefined,
    state: SearchStateEnum.Feedback | SearchStateEnum.Cart,
  ): number {
    const searchIdValue = value?.trim();

    if (!searchIdValue) {
      throw new Error(
        `The --search-id argument is required with --state ${state}`,
      );
    }

    const searchId = Number(searchIdValue);

    if (!Number.isInteger(searchId) || searchId <= 0) {
      throw new Error("The --search-id argument must be a positive integer");
    }

    return searchId;
  }
}
