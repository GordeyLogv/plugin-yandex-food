import { inject, injectable } from "inversify";

import type {
  IAuthService,
  INormalizedCommand,
  ISearchService,
} from "../../../../common/interfaces";

import { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchService implements ISearchService {
  constructor(
    @inject(TOKENS.AuthService)
    private readonly authService: IAuthService,
  ) {}

  public async execute(
    _normalizedRequest: INormalizedCommand,
  ): Promise<string> {
    const authState = await this.authService.ensureAuthenticated(
      SessionProvider.YandexFood,
    );

    return `Получено состояние сессии Яндекс ID (записей cookie — ${authState.cookies.length}).`;
  }
}
