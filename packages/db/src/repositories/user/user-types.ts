import { randomUUID } from "node:crypto";
import type { Prisma, UserRole } from "@prisma/client";
import { AUDIT_ACTION } from "../../audit-actions.js";
import { activeBanFilter } from "../ban.repository.js";
import { LIVE_CLASS_FILTER } from "../class.repository.js";
import type { ConsolePage, SortDir } from "../console-page.js";
import { friendshipRepository } from "../friendship.repository.js";

/** What a role change did, or the reason it did nothing. */
export type ChangeRoleResult =
  | { ok: true; previousRole: UserRole }
  | { ok: false; reason: "NOT_FOUND" | "LAST_ADMIN" };

/** The audit action every role change writes, read back by heldAdminRoleSince. */
export const ROLE_UPDATE_ACTION = AUDIT_ACTION.user.roleUpdate;

export const CONSOLE_TARGET = {
  id: true,
  email: true,
  displayName: true,
  username: true,
  role: true,
} as const satisfies Prisma.UserSelect;

/** An account as the console's gestures on it read it first (findConsoleTarget). */
export type ConsoleTarget = Prisma.UserGetPayload<{ select: typeof CONSOLE_TARGET }>;

/** The columns the console's account list sorts by. */
export type ConsoleUserSort =
  | "user"
  | "email"
  | "role"
  | "level"
  | "xp"
  | "streak"
  | "badges"
  | "created"
  | "active";

export interface ConsoleUserQuery extends ConsolePage {
  /** Part of an address, a @pseudo or a display name; empty for none. */
  q: string;
  role: UserRole | undefined;
  sort: { key: ConsoleUserSort; dir: SortDir };
}

export const CONSOLE_USER_ROW = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  // The stored value, a marker or a path: the console signs or prefixes it
  // (apps/admin/lib/avatar.ts) to show the picture beside the name.
  avatarUrl: true,
  role: true,
  level: true,
  xpTotal: true,
  streakDays: true,
  createdAt: true,
  lastActiveAt: true,
  _count: {
    select: {
      badges: true,
      certificates: { where: { revokedAt: null } },
    },
  },
} as const satisfies Prisma.UserSelect;

export type ConsoleUserRow = Prisma.UserGetPayload<{ select: typeof CONSOLE_USER_ROW }>;

export const CLASS_PLACE = {
  id: true,
  name: true,
  promotion: { select: { name: true, establishment: { select: { name: true } } } },
} as const satisfies Prisma.ClassSelect;

/** One account as its page in the console reads it: who it is and what it set. */
export const CONSOLE_PROFILE = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  role: true,
  level: true,
  xpTotal: true,
  streakDays: true,
  longestStreak: true,
  streakFreezes: true,
  createdAt: true,
  lastActiveAt: true,
  preferences: {
    select: {
      theme: true,
      emailNotifications: true,
      spacedRepetition: true,
      reviewReminders: true,
      weeklyDigest: true,
      streakReminder: true,
      publicProfile: true,
      leaderboardVisibility: true,
      friendsLeaderboard: true,
      learningGoals: true,
      startingLevel: true,
    },
  },
  placementResult: {
    select: { devScore: true, cybersecScore: true, networkScore: true, completedAt: true },
  },
  _count: {
    select: {
      badges: true,
      certificates: { where: { revokedAt: null } },
      questions: true,
      answers: true,
      skipWaivers: { where: { grantReason: "placement_test" } },
    },
  },
  classMemberships: { select: { class: { select: CLASS_PLACE } } },
  taughtClasses: { select: { subject: true, class: { select: CLASS_PLACE } } },
} as const satisfies Prisma.UserSelect;

export type ConsoleProfile = Prisma.UserGetPayload<{ select: typeof CONSOLE_PROFILE }>;

export const OWN_ACCOUNT = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  role: true,
  createdAt: true,
  lastActiveAt: true,
  _count: { select: { auditLogs: true } },
} as const satisfies Prisma.UserSelect;

/** The administrator's own account, for the console's « Mon compte ». */
export type OwnConsoleAccount = Prisma.UserGetPayload<{ select: typeof OWN_ACCOUNT }>;

/** The profile fields the console edits, and the avatar it can only clear. */
export type ConsoleProfileField = "displayName" | "username" | "bio" | "avatar";

export type ConsoleProfileUpdate =
  | { ok: true; changed: Exclude<ConsoleProfileField, "avatar">[] }
  | { ok: false; reason: "NOT_FOUND" | "USERNAME_TAKEN" | "USERNAME_REQUIRED" };

export type ConsoleProfileReset =
  | {
      ok: true;
      /** What the field holds now. */
      value: string | null;
      /** The avatar the reset cleared, for the caller to remove its file. */
      clearedAvatar: string | null;
    }
  | { ok: false; reason: "NOT_FOUND" | "UNCHANGED" | "NO_USERNAME" | "USERNAME_TAKEN" };

/** The audit actions of the console's gestures on a profile and its sessions. */
export const CONSOLE_PROFILE_ACTION = {
  update: AUDIT_ACTION.user.profileUpdate,
  reset: AUDIT_ACTION.user.profileReset,
  sessionsRevoked: AUDIT_ACTION.user.sessionsRevoked,
} as const;

/** Tries before a generated handle is given up on: each one is new. */
export const GENERATED_USERNAME_TRIES = 5;

/**
 * A handle nobody chose, for an account whose own the console reset:
 * "utilisateur-" and eight hex characters, inside the rules of usernameSchema.
 */
export function generatedUsername(): string {
  return `utilisateur-${randomUUID().slice(0, 8)}`;
}

/** A unique-constraint violation: somebody took the handle between the check and the write. */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

/** What the console's quick search shows of an account: enough to tell two apart. */
export const CONSOLE_USER_HIT = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  role: true,
} as const satisfies Prisma.UserSelect;

export type ConsoleUserHit = Prisma.UserGetPayload<{ select: typeof CONSOLE_USER_HIT }>;

/**
 * The order of each sortable column. The id comes last everywhere: rows that
 * tie (a hundred accounts at level 1) would otherwise trade places between two
 * pages, and one could show up twice while another never shows.
 *
 * No column sorts by certificates: the list counts the ones still valid, and
 * the database can only order by all of them, revoked included. A sort that
 * disagrees with the number on screen is worse than none.
 */
export function consoleUserOrder(
  key: ConsoleUserSort,
  dir: SortDir,
): Prisma.UserOrderByWithRelationInput[] {
  const tieBreak: Prisma.UserOrderByWithRelationInput = { id: "asc" };
  switch (key) {
    case "user":
      // A handle when there is one, the display name until onboarding gives one.
      return [{ username: { sort: dir, nulls: "last" } }, { displayName: dir }, tieBreak];
    case "email":
      return [{ email: dir }, tieBreak];
    case "role":
      // The enum is declared STUDENT, TEACHER, ADMIN, and the console reads
      // roles most privileged first: ascending there is descending here.
      return [{ role: dir === "asc" ? "desc" : "asc" }, tieBreak];
    case "level":
      return [{ level: dir }, tieBreak];
    case "xp":
      return [{ xpTotal: dir }, tieBreak];
    case "streak":
      return [{ streakDays: dir }, tieBreak];
    case "badges":
      return [{ badges: { _count: dir } }, tieBreak];
    case "created":
      return [{ createdAt: dir }, tieBreak];
    case "active":
      return [{ lastActiveAt: dir }, tieBreak];
  }
}

/**
 * The accounts a console search matches. A leading @ is dropped, so "@amelie"
 * finds the handle the list prints that way.
 */
export function consoleUserWhere(q: string, role: UserRole | undefined): Prisma.UserWhereInput {
  const term = q.trim().replace(/^@/u, "");
  const terms: Prisma.UserWhereInput[] = [];
  if (role !== undefined) terms.push({ role });
  if (term !== "") {
    terms.push({
      OR: [
        { email: { contains: term, mode: "insensitive" } },
        { username: { contains: term, mode: "insensitive" } },
        { displayName: { contains: term, mode: "insensitive" } },
      ],
    });
  }
  return { AND: terms };
}

/**
 * Who a console announcement goes to: every account, the accounts of some
 * roles, the members of some classes, or one account, written to from its
 * page in the console.
 */
export type AnnouncementAudience =
  | { kind: "ALL" }
  | { kind: "ROLES"; roles: readonly UserRole[] }
  | { kind: "CLASSES"; classIds: readonly string[] }
  | { kind: "USER"; userId: string };

/**
 * The accounts an audience reaches, as a filter: the count shown before the
 * send and the list it goes to are read through the same one, so the number
 * confirmed is the number sent.
 *
 * A banned account is left out: it cannot sign in to read the message, and it
 * would find it waiting the day the ban ends, out of date. A deleted account
 * needs no clause, its row is gone with it. A class reaches its members while
 * it is live (LIVE_CLASS_FILTER), like a tournament announcement; its
 * teachers are not members, and are reached by their role.
 */
export function announcementAudienceWhere(
  audience: AnnouncementAudience,
  now: Date,
): Prisma.UserWhereInput {
  const notBanned: Prisma.UserWhereInput = { bans: { none: activeBanFilter(now) } };
  switch (audience.kind) {
    case "ALL":
      return notBanned;
    case "ROLES":
      return { AND: [notBanned, { role: { in: [...audience.roles] } }] };
    case "CLASSES":
      return {
        AND: [
          notBanned,
          {
            classMemberships: {
              some: { classId: { in: [...audience.classIds] }, class: LIVE_CLASS_FILTER },
            },
          },
        ],
      };
    case "USER":
      return { AND: [notBanned, { id: audience.userId }] };
  }
}

export const WEEK_MS = 7 * 86_400_000;

/**
 * How a profile opens for its reader: not at all, as a public profile, or as
 * a private one the reader was let into (their own, or an accepted friend's).
 */
export type ProfileAccess = "closed" | "public" | "private";

/** What a public profile's link preview names: nothing a stranger could not read on it. */
export interface ProfilePreviewCard {
  username: string;
  displayName: string;
  xpTotal: number;
  streakDays: number;
  badges: number;
}

/**
 * Whether this reader may open this person's profile: a public one, their
 * own, or an accepted friend's. The one rule behind findPublicProfile and
 * isProfileOpenTo, so the light check and the full read never disagree.
 */
export async function profileOpensTo(
  owner: { id: string; preferences: { publicProfile: boolean } | null },
  viewerId: string | null,
): Promise<boolean> {
  if (owner.preferences?.publicProfile !== false) return true;
  if (viewerId === null) return false;
  if (viewerId === owner.id) return true;
  return (await friendshipRepository.between(viewerId, owner.id))?.status === "ACCEPTED";
}
