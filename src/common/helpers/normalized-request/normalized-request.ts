import { injectable } from "inversify";

import { parseArgs } from "node:util";

import type {
  INormalizedRequest,
  INormalizedRequestHelper,
} from "../../interfaces";

import { mapCommand } from "../../mappers";

@injectable()
export class NormalizedRequestHelper implements INormalizedRequestHelper {
  execute(request: string[]): INormalizedRequest {
    const { values } = parseArgs({
      args: request,
      options: {
        query: { type: "string" },
        message: { type: "string" },
      },
      strict: true,
    });

    if (!values.query?.trim()) {
      throw new Error("The --query argument is required");
    }

    if (!values.message?.trim()) {
      throw new Error("The --message argument is required");
    }

    return {
      command: mapCommand(values.query),
      message: values.message,
    };
  }
}
