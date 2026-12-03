import type { User } from "@supabase/supabase-js";
import {
  accountDeletionRepository,
  certificateRepository,
  messageRepository,
  moderationRepository,
  preferencesRepository,
  userRepository,
} from "@cyberlearn/db";
import { canDisableOwnMfa } from "@/lib/auth/mfa-removal";
import { resolveAvatarSrc } from "@/lib/avatar/storage";
import type {
  AccountSectionData,
  DataSectionData,
  ModerationSectionData,
  NotificationsSectionData,
  PreferencesSectionData,
  PrivacySectionData,
  ProfileSectionData,
  SettingsData,
} from "./settings-data";

/**
 * Reads each settings section for one person, on the server, for the
 * drawer's request (/api/me/settings), which calls them all at once.
 *
 * The defaults when a row is missing: privacy first for the leaderboard,
 * every reminder on.
 */

export async function loadProfileSection(userId: string): Promise<ProfileSectionData> {
  const user = await userRepository.findProfileSettings(userId);
  const avatarUrl = user?.avatarUrl ?? "";
  // An uploaded photo needs a signed URL for its preview; built-ins and
  // glyphs pass through unchanged (the form draws those itself).
  const avatarPreview = avatarUrl.startsWith("__upload:")
    ? await resolveAvatarSrc(avatarUrl)
    : null;
  return {
    username: user?.username ?? "",
    displayName: user?.displayName ?? "",
    bio: user?.bio ?? "",
    avatarUrl,
    avatarPreview,
  };
}

export async function loadPrivacySection(userId: string): Promise<PrivacySectionData> {
  const [prefs, blocked] = await Promise.all([
    preferencesRepository.findPrivacySettings(userId),
    messageRepository.listBlocked(userId),
  ]);
  return {
    visibility: prefs?.leaderboardVisibility ?? "ANONYMOUS",
    publicProfile: prefs?.publicProfile ?? true,
    friendsLeaderboard: prefs?.friendsLeaderboard ?? false,
    messagesFrom: prefs?.messagesFrom ?? "EVERYONE",
    blocked: blocked.map((b) => ({ id: b.id, displayName: b.displayName, username: b.username })),
  };
}

export async function loadPreferencesSection(userId: string): Promise<PreferencesSectionData> {
  const prefs = await preferencesRepository.findSpacedRepetition(userId);
  return { spacedRepetition: prefs?.spacedRepetition ?? true };
}

export async function loadNotificationsSection(userId: string): Promise<NotificationsSectionData> {
  const prefs = await preferencesRepository.findNotificationSettings(userId);
  return {
    reviewReminders: prefs?.reviewReminders ?? true,
    weeklyDigest: prefs?.weeklyDigest ?? true,
    streakReminder: prefs?.streakReminder ?? true,
    emailNotifications: prefs?.emailNotifications ?? true,
  };
}

export async function loadModerationSection(userId: string): Promise<ModerationSectionData> {
  const events = await moderationRepository.findForUser(userId);
  return {
    events: events.map((event) => ({
      id: event.id,
      surface: event.surface,
      excerpt: event.excerpt,
      outcome: event.outcome,
      createdAt: event.createdAt.toISOString(),
      reviewedAt: event.reviewedAt?.toISOString() ?? null,
    })),
  };
}

/**
 * The sign-in identity is the session's own; whether the panel offers to
 * remove the second factor depends on the role, read from the database.
 */
export async function loadAccountSection(user: User): Promise<AccountSectionData> {
  return {
    email: user.email ?? null,
    emailConfirmed: Boolean(user.email_confirmed_at),
    canDisableMfa: await canDisableOwnMfa(user.id),
  };
}

export async function loadDataSection(userId: string): Promise<DataSectionData> {
  const [activeExpiry, certificateCount] = await Promise.all([
    accountDeletionRepository.findActiveExpiry(userId),
    certificateRepository.countForUser(userId),
  ]);
  return {
    pendingExpiresAt: activeExpiry?.toISOString() ?? null,
    certificateCount,
  };
}

/** Every section, read in parallel: what the drawer opens with. */
export async function loadSettings(user: User): Promise<SettingsData> {
  const [profile, privacy, preferences, notifications, moderation, account, data] =
    await Promise.all([
      loadProfileSection(user.id),
      loadPrivacySection(user.id),
      loadPreferencesSection(user.id),
      loadNotificationsSection(user.id),
      loadModerationSection(user.id),
      loadAccountSection(user),
      loadDataSection(user.id),
    ]);
  return { profile, privacy, preferences, notifications, moderation, account, data };
}
