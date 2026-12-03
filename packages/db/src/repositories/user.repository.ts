import { userProfileMethods } from "./user/user-profile.js";
import { userConsoleMethods } from "./user/user-console.js";

export {
  CONSOLE_PROFILE_ACTION,
  announcementAudienceWhere,
  consoleUserWhere,
  generatedUsername,
  type AnnouncementAudience,
  type ChangeRoleResult,
  type ConsoleProfile,
  type ConsoleProfileField,
  type ConsoleProfileReset,
  type ConsoleProfileUpdate,
  type ConsoleTarget,
  type ConsoleUserHit,
  type ConsoleUserQuery,
  type ConsoleUserRow,
  type ConsoleUserSort,
  type OwnConsoleAccount,
  type ProfileAccess,
  type ProfilePreviewCard,
} from "./user/user-types.js";

export const userRepository = {
  ...userProfileMethods,
  ...userConsoleMethods,
};
