import { inject, injectable } from "inversify";

import type {
  IAuthService,
  IProfileService,
  ProfileCommandResult,
} from "../../../../common/interfaces";

import { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class ProfileService implements IProfileService {
  constructor(
    @inject(TOKENS.AuthService)
    private readonly authService: IAuthService,
  ) {}

  public async execute(): Promise<ProfileCommandResult> {
    await this.authService.ensureAuthenticated(SessionProvider.YandexFood);

    return "Профиль пока не реализован";
  }
}
