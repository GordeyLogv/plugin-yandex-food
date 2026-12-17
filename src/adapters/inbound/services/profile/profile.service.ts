import { inject, injectable } from "inversify";

import type {
  IAuthService,
  IOrderMatchingTool,
  IOrdersPipeline,
  IProfileService,
  IProfileStatisticsTool,
  ISearchResultRepository,
  ProfileCommandResult,
} from "../../../../common/interfaces";

import { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class ProfileService implements IProfileService {
  constructor(
    @inject(TOKENS.AuthService)
    private readonly authService: IAuthService,
    @inject(TOKENS.SearchResultRepository)
    private readonly searchResultRepository: ISearchResultRepository,
    @inject(TOKENS.OrdersPipeline)
    private readonly ordersPipeline: IOrdersPipeline,
    @inject(TOKENS.OrderMatchingTool)
    private readonly orderMatchingTool: IOrderMatchingTool,
    @inject(TOKENS.ProfileStatisticsTool)
    private readonly profileStatisticsTool: IProfileStatisticsTool,
  ) {}

  public async execute(): Promise<ProfileCommandResult> {
    const candidates = await this.searchResultRepository.getInCartOffers();

    if (candidates.length > 0) {
      const authState =
        await this.authService.ensureAuthenticated(SessionProvider.YandexFood);
      const orders = await this.ordersPipeline.execute(authState.cookies);
      const matches = this.orderMatchingTool.execute(candidates, orders);

      if (matches.length > 0) {
        await this.searchResultRepository.saveOrderMatches(matches);
      }
    }

    const rows =
      await this.searchResultRepository.getProfileStatisticsData();

    return this.profileStatisticsTool.execute(rows, new Date());
  }
}
