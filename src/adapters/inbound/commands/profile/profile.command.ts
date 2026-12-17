import { inject, injectable } from "inversify";

import type {
  ICommand,
  IProfileService,
  ProfileCommandResult,
} from "../../../../common/interfaces";

import { CommandEnum } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class ProfileCommand implements ICommand {
  readonly command = CommandEnum.Profile;

  constructor(
    @inject(TOKENS.ProfileService)
    private readonly profileService: IProfileService,
  ) {}

  async execute(): Promise<ProfileCommandResult> {
    return this.profileService.execute();
  }
}
