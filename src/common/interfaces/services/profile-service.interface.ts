import type { ProfileCommandResult } from "../profile";

export interface IProfileService {
  execute(): Promise<ProfileCommandResult>;
}
