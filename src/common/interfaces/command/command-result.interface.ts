import type { ProfileCommandResult } from "../profile";
import type { SearchCommandResult } from "../search";

export type CommandResult = SearchCommandResult | ProfileCommandResult;
