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
        data: { type: "string" },
        query: { type: "string" },
        message: { type: "string" },
        address: { type: "string" },
      },
      strict: true,
    });

    if (!values.data?.trim()) {
      throw new Error("The --data argument is required");
    }

    if (!values.query?.trim()) {
      throw new Error("The --query argument is required");
    }

    if (!values.message?.trim()) {
      throw new Error("The --message argument is required");
    }

    const address = values.address?.trim();

    return {
      dataDir: { DirPath: values.data },
      request: {
        command: mapCommand(values.query),
        message: values.message,
        ...(address === undefined || address === "" ? {} : { address }),
      },
    };
  }
}
