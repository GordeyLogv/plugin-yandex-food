import { inject, injectable } from "inversify";

import type {
  ICommand,
  INormalizedCommand,
  ISessionService,
  IYandexFoodAuthTool,
} from "../../../../common/interfaces";

import { CommandEnum } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchCommand implements ICommand {
  readonly command = CommandEnum.Search;

  constructor(
    @inject(TOKENS.YandexFoodAuthTool)
    private readonly authTool: IYandexFoodAuthTool,
    @inject(TOKENS.SessionService)
    private readonly sessionService: ISessionService,
  ) {}

  async execute(_normalizedRequest: INormalizedCommand): Promise<string> {
    const authState = await this.authTool.execute();

    return `Получено состояние сессии Яндекс ID (записей cookie — ${authState.cookies.length}).`;
  }
}
