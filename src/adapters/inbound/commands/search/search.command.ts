import { inject, injectable } from "inversify";

import type {
  ICommand,
  INormalizedCommand,
  ISessionService,
} from "../../../../common/interfaces";

import { CommandEnum, SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchCommand implements ICommand {
  readonly command = CommandEnum.Search;

  constructor(
    @inject(TOKENS.SessionService)
    private readonly sessionService: ISessionService,
  ) {}

  async execute(_normalizedRequest: INormalizedCommand): Promise<string> {
    const authState = await this.sessionService.ensureAuthenticated(
      SessionProvider.YandexFood,
    );

    return `Получено состояние сессии Яндекс ID (записей cookie — ${authState.cookies.length}).`;
  }
}
