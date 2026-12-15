import { inject, injectable } from "inversify";

import type {
  IAuthService,
  INormalizedCommand,
  ISearchPipeline,
  ISearchService,
} from "../../../../common/interfaces";

import { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchService implements ISearchService {
  constructor(
    @inject(TOKENS.AuthService)
    private readonly authService: IAuthService,
    @inject(TOKENS.SearchPipeline)
    private readonly searchPipeline: ISearchPipeline,
  ) {}

  public async execute(
    normalizedRequest: INormalizedCommand,
  ): Promise<string> {
    const authState = await this.authService.ensureAuthenticated(
      SessionProvider.YandexFood,
    );
    const result = await this.searchPipeline.execute(
      authState.cookies,
      normalizedRequest.message,
      normalizedRequest.address,
    );

    return JSON.stringify(result);
  }
}