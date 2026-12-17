import { inject, injectable } from "inversify";

import type {
  IAuthService,
  IEnrichmentPipeline,
  INormalizedSearchCommand,
  IOfferSelectionTool,
  ISearchCompactResultMapper,
  ISearchPipeline,
  ISearchResult,
  ISearchResultRepository,
  ISearchTopService,
} from "../../../../common/interfaces";

import { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchTopService implements ISearchTopService {
  constructor(
    @inject(TOKENS.AuthService)
    private readonly authService: IAuthService,
    @inject(TOKENS.SearchPipeline)
    private readonly searchPipeline: ISearchPipeline,
    @inject(TOKENS.EnrichmentPipeline)
    private readonly enrichmentPipeline: IEnrichmentPipeline,
    @inject(TOKENS.OfferSelectionTool)
    private readonly offerSelectionTool: IOfferSelectionTool,
    @inject(TOKENS.SearchCompactResultMapper)
    private readonly searchCompactResultMapper: ISearchCompactResultMapper,
    @inject(TOKENS.SearchResultRepository)
    private readonly searchResultRepository: ISearchResultRepository,
  ) {}

  public async execute(
    normalizedRequest: INormalizedSearchCommand,
  ): Promise<ISearchResult> {
    const authState = await this.authService.ensureAuthenticated(
      SessionProvider.YandexFood,
    );
    const result = await this.searchPipeline.execute(
      authState.cookies,
      normalizedRequest.message,
      normalizedRequest.address,
    );
    const { places } = await this.enrichmentPipeline.execute(
      authState.cookies,
      result.coordinates,
      result.places,
    );
    const selectionResult = this.offerSelectionTool.execute(
      places,
      normalizedRequest.strategy,
      normalizedRequest.message,
    );

    const compactResult = this.searchCompactResultMapper.map({
      query: result.query,
      address: result.address,
      strategy: normalizedRequest.strategy,
      userQuery: normalizedRequest.message,
      selectionResult,
    });
    const searchId = await this.searchResultRepository.create(
      SessionProvider.YandexFood,
      compactResult,
      selectionResult.offers,
      result.coordinates,
    );

    return { ...compactResult, searchId };
  }
}
