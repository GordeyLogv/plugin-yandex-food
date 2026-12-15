import { inject, injectable } from "inversify";

import type {
  IAuthService,
  IEnrichmentPipeline,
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
    @inject(TOKENS.EnrichmentPipeline)
    private readonly enrichmentPipeline: IEnrichmentPipeline,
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
    const places = await this.enrichmentPipeline.execute(
      authState.cookies,
      result.coordinates,
      result.places,
    );

    return JSON.stringify({
      query: result.query,
      address: result.address,
      places,
    });
  }
}