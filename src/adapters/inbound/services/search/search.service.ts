import { inject, injectable } from "inversify";

import type {
  IAuthService,
  IEnrichmentPipeline,
  INormalizedCommand,
  IOfferSelectionStats,
  IOfferSelectionTool,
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
    @inject(TOKENS.OfferSelectionTool)
    private readonly offerSelectionTool: IOfferSelectionTool,
  ) {}

  public async execute(normalizedRequest: INormalizedCommand): Promise<string> {
    const authState = await this.authService.ensureAuthenticated(
      SessionProvider.YandexFood,
    );
    const result = await this.searchPipeline.execute(
      authState.cookies,
      normalizedRequest.message,
      normalizedRequest.address,
    );
    const { places, skipped } = await this.enrichmentPipeline.execute(
      authState.cookies,
      result.coordinates,
      result.places,
    );
    const selectionResult = this.offerSelectionTool.execute(
      places,
      normalizedRequest.strategy,
      normalizedRequest.message,
    );
    return JSON.stringify({
      query: result.query,
      address: result.address,
      strategy: normalizedRequest.strategy,
      offers: selectionResult.offers,
      stats: selectionResult.stats,
      enrichment: { skipped },
      ...(selectionResult.offers.length === 0
        ? {
            message: this.buildNoOffersMessage(
              normalizedRequest.message,
              selectionResult.stats,
            ),
          }
        : {}),
    });
  }

  private buildNoOffersMessage(
    query: string,
    stats: IOfferSelectionStats,
  ): string {
    const rejectionSummary = this.buildRejectionSummary(stats);

    return (
      `По запросу «${query}» не найдено подходящего блюда. ` +
      `Основные причины отказов: ${rejectionSummary}. ` +
      `Плагин рассчитан на готовые блюда — попробуйте конкретное: бургер, пицца, шашлык, плов, суп.`
    );
  }

  private buildRejectionSummary(stats: IOfferSelectionStats): string {
    return Object.entries(stats.rejected.byReason)
      .sort(([, left], [, right]) => (right ?? 0) - (left ?? 0))
      .slice(0, 3)
      .map(([reason, count]) => `${reason} (${count ?? 0})`)
      .join(", ");
  }
}
