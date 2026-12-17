import { CommandEnum } from "../../enums";

export function mapCommand(value: string): CommandEnum {
  switch (value) {
    case CommandEnum.Search:
      return CommandEnum.Search;
    case CommandEnum.Profile:
      return CommandEnum.Profile;
    default:
      throw new Error(`Unknown command: ${value}`);
  }
}
