import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "../../prisma.js";
import { readSlice, type ConsoleSlice } from "../console-page.js";
import {
  CONSOLE_PROFILE,
  CONSOLE_PROFILE_ACTION,
  CONSOLE_USER_HIT,
  CONSOLE_USER_ROW,
  GENERATED_USERNAME_TRIES,
  OWN_ACCOUNT,
  ROLE_UPDATE_ACTION,
  WEEK_MS,
  announcementAudienceWhere,
  consoleUserOrder,
  consoleUserWhere,
  generatedUsername,
  isUniqueViolation,
  type AnnouncementAudience,
  type ChangeRoleResult,
  type ConsoleProfile,
  type ConsoleProfileField,
  type ConsoleProfileReset,
  type ConsoleProfileUpdate,
  type ConsoleUserHit,
  type ConsoleUserQuery,
  type ConsoleUserRow,
  type OwnConsoleAccount,
} from "./user-types.js";

export const userConsoleMethods = {
  /**
   * Changes an account's role, and never leaves the console without an
   * administrator.
   *
   * The gate is here, in the transaction that writes the role, rather than in
   * the action that calls it. Counting the administrators and then updating
   * leaves a gap: two administrators demoting each other at the same moment
   * would each count two, each succeed, and nobody could open the console
   * again. Every ADMIN row is locked first, so the second demotion waits for
   * the first and then counts what the first one left.
   *
   * The audit row is written in the same transaction as the role. A change of
   * privilege with no trace is the one thing the log exists to rule out, and
   * an audit write that failed after the update had committed would leave
   * exactly that. Now both land or neither does.
   *
   * Setting the role an account already has is not an error, and writes
   * nothing, to the account or to the log.
   */
  async changeRole(
    userId: string,
    role: UserRole,
    by: { actorId: string },
  ): Promise<ChangeRoleResult> {
    return prisma.$transaction(async (tx): Promise<ChangeRoleResult> => {
      const admins = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "users" WHERE "role" = 'ADMIN' FOR UPDATE`;
      const target = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (target === null) return { ok: false, reason: "NOT_FOUND" };
      if (target.role === role) return { ok: true, previousRole: target.role };
      if (target.role === "ADMIN" && admins.length <= 1) {
        return { ok: false, reason: "LAST_ADMIN" };
      }
      await tx.user.update({ where: { id: userId }, data: { role } });
      await tx.auditLog.create({
        data: {
          actorId: by.actorId,
          action: ROLE_UPDATE_ACTION,
          targetType: "User",
          targetId: userId,
          metadata: { newRole: role, previousRole: target.role },
        },
      });
      return { ok: true, previousRole: target.role };
    });
  },

  /**
   * Whether the account held the ADMIN role at any point since `since`, as far
   * as the audit log can tell: a change that made it an administrator, or one
   * that took the role away, in that span.
   *
   * The console refuses to reset an administrator's second factor. Without
   * this, three gestures from one stolen admin session would get round it:
   * demote the administrator, reset the factor of what is now a learner,
   * promote them back, and enrol a new factor with the phished password alone.
   * The demotion is in the log, with the role it replaced, and that is what
   * keeps the reset refused.
   */
  async heldAdminRoleSince(userId: string, since: Date): Promise<boolean> {
    const change = await prisma.auditLog.findFirst({
      where: {
        action: ROLE_UPDATE_ACTION,
        targetType: "User",
        targetId: userId,
        createdAt: { gte: since },
        OR: [
          { metadata: { path: ["previousRole"], equals: "ADMIN" } },
          { metadata: { path: ["newRole"], equals: "ADMIN" } },
        ],
      },
      select: { id: true },
    });
    return change !== null;
  },

  /**
   * One page of the console's account list, under its search and role filter.
   * The console used to load every account to filter them in the browser.
   */
  async listForConsole(query: ConsoleUserQuery): Promise<ConsoleSlice<ConsoleUserRow>> {
    const where = consoleUserWhere(query.q, query.role);
    return readSlice(
      query,
      () => prisma.user.count({ where }),
      ({ skip, take }) =>
        prisma.user.findMany({
          where,
          orderBy: consoleUserOrder(query.sort.key, query.sort.dir),
          skip,
          take,
          select: CONSOLE_USER_ROW,
        }),
    );
  },

  /**
   * The few accounts the console's quick search offers for a term: the same
   * match as the list's search box, the most recently active first, since the
   * account someone is looking for is usually one that just did something.
   * An empty term matches nothing rather than everyone.
   */
  async searchForConsole(q: string, take: number): Promise<ConsoleUserHit[]> {
    if (q.trim().replace(/^@/u, "") === "") return [];
    return prisma.user.findMany({
      where: consoleUserWhere(q, undefined),
      orderBy: [{ lastActiveAt: "desc" }, { id: "asc" }],
      take,
      select: CONSOLE_USER_HIT,
    });
  },

  /** The figures above the account list, over every account whatever the filter. */
  async consoleCounts(now: Date): Promise<{ total: number; admins: number; activeWeek: number }> {
    const [total, admins, activeWeek] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.user.count({ where: { lastActiveAt: { gte: new Date(now.getTime() - WEEK_MS) } } }),
    ]);
    return { total, admins, activeWeek };
  },

  /** The administrators, by name: who a ticket can be given to. */
  async listAdmins() {
    return prisma.user.findMany({
      where: { role: "ADMIN" },
      orderBy: { displayName: "asc" },
      select: { id: true, username: true, displayName: true },
    });
  },

  /**
   * One account for its page in the console: identity, counters, settings,
   * placement test and classes, in one read. The page used to query Prisma
   * itself, and read neither the bio nor the settings.
   */
  async findConsoleProfile(userId: string): Promise<ConsoleProfile | null> {
    return prisma.user.findUnique({ where: { id: userId }, select: CONSOLE_PROFILE });
  },

  /**
   * The signed-in administrator's own account: who the console knows them
   * as, and how many entries of the audit log they wrote.
   */
  async findOwnConsoleAccount(userId: string): Promise<OwnConsoleAccount | null> {
    return prisma.user.findUnique({ where: { id: userId }, select: OWN_ACCOUNT });
  },

  /**
   * Signs the account out everywhere: every session Supabase Auth holds for
   * it, on the site, the app and the console alike. Returns how many there
   * were.
   *
   * A statement on auth.sessions rather than a call to Supabase: its admin
   * signOut takes the user's own token, which the console never holds. The
   * refresh tokens go with their sessions, by the cascade on their foreign
   * key, so no client can renew one. The site and the app check the session
   * on every request (getUser), and stop at the next one; a token already
   * issued is still accepted by the Data API until it expires, an hour at most.
   *
   * The audit row is written in the same transaction: the sessions and their
   * trace go together or not at all.
   */
  async revokeAllSessions(userId: string, by: { actorId: string }): Promise<number> {
    return prisma.$transaction(async (tx) => {
      const revoked =
        await tx.$executeRaw`DELETE FROM auth.sessions WHERE user_id = ${userId}::uuid`;
      await tx.auditLog.create({
        data: {
          actorId: by.actorId,
          action: CONSOLE_PROFILE_ACTION.sessionsRevoked,
          targetType: "User",
          targetId: userId,
          metadata: { sessionsRevoked: revoked },
        },
      });
      return revoked;
    });
  },

  /**
   * The name shown, the handle and the bio, as an administrator corrected
   * them. The bounds are the caller's (the same as the site's forms); the
   * handle being free is checked here, in the transaction that writes it, and
   * the unique index settles a race.
   *
   * An account that has a handle keeps one: `username: null` is accepted only
   * from an account still in onboarding, which has none yet. Nothing changed
   * writes nothing, to the account or to the log.
   */
  async updateProfileFromConsole(
    userId: string,
    input: { displayName: string; username: string | null; bio: string | null },
    by: { actorId: string },
  ): Promise<ConsoleProfileUpdate> {
    try {
      return await prisma.$transaction(async (tx): Promise<ConsoleProfileUpdate> => {
        const before = await tx.user.findUnique({
          where: { id: userId },
          select: { username: true, displayName: true, bio: true },
        });
        if (before === null) return { ok: false, reason: "NOT_FOUND" };
        if (input.username === null && before.username !== null) {
          return { ok: false, reason: "USERNAME_REQUIRED" };
        }

        const changed: Exclude<ConsoleProfileField, "avatar">[] = [];
        if (input.displayName !== before.displayName) changed.push("displayName");
        if (input.username !== before.username) changed.push("username");
        if (input.bio !== before.bio) changed.push("bio");
        if (changed.length === 0) return { ok: true, changed };

        if (input.username !== null && input.username !== before.username) {
          const holder = await tx.user.findUnique({
            where: { username: input.username },
            select: { id: true },
          });
          if (holder !== null && holder.id !== userId) {
            return { ok: false, reason: "USERNAME_TAKEN" };
          }
        }

        await tx.user.update({
          where: { id: userId },
          data: { displayName: input.displayName, username: input.username, bio: input.bio },
        });
        await tx.auditLog.create({
          data: {
            actorId: by.actorId,
            action: CONSOLE_PROFILE_ACTION.update,
            targetType: "User",
            targetId: userId,
            // The fields are named, not copied: the log keeps who changed
            // what, not a second copy of somebody's name, handle or bio. A
            // copy would also outlive the account, since an erasure
            // pseudonymises the rows where it acted, not those about it.
            metadata: { fields: changed },
          },
        });
        return { ok: true, changed };
      });
    } catch (error) {
      if (isUniqueViolation(error)) return { ok: false, reason: "USERNAME_TAKEN" };
      throw error;
    }
  },

  /**
   * Puts one profile field back to what nobody chose: the name shown becomes
   * the handle, the handle a generated one, the bio and the avatar nothing.
   * For a name or a picture that should not be there, without having to type
   * a replacement for somebody.
   *
   * Returns the avatar it cleared, so the caller can remove an uploaded
   * picture's file: storage is not transactional, and a file that outlives
   * its row is a loose end to report, not a reason to keep the row.
   */
  async resetProfileFieldFromConsole(
    userId: string,
    field: ConsoleProfileField,
    by: { actorId: string },
    newUsername: () => string = generatedUsername,
  ): Promise<ConsoleProfileReset> {
    try {
      return await prisma.$transaction(async (tx): Promise<ConsoleProfileReset> => {
        const before = await tx.user.findUnique({
          where: { id: userId },
          select: { username: true, displayName: true, bio: true, avatarUrl: true },
        });
        if (before === null) return { ok: false, reason: "NOT_FOUND" };

        let data: Prisma.UserUpdateInput;
        let value: string | null = null;
        switch (field) {
          case "displayName": {
            if (before.username === null) return { ok: false, reason: "NO_USERNAME" };
            if (before.displayName === before.username) return { ok: false, reason: "UNCHANGED" };
            value = before.username;
            data = { displayName: value };
            break;
          }
          case "username": {
            if (before.username === null) return { ok: false, reason: "NO_USERNAME" };
            for (let attempt = 0; attempt < GENERATED_USERNAME_TRIES && value === null; attempt++) {
              const candidate = newUsername();
              const holder = await tx.user.findUnique({
                where: { username: candidate },
                select: { id: true },
              });
              if (holder === null) value = candidate;
            }
            if (value === null) return { ok: false, reason: "USERNAME_TAKEN" };
            data = { username: value };
            break;
          }
          case "bio": {
            if (before.bio === null) return { ok: false, reason: "UNCHANGED" };
            data = { bio: null };
            break;
          }
          case "avatar": {
            if (before.avatarUrl === null) return { ok: false, reason: "UNCHANGED" };
            data = { avatarUrl: null };
            break;
          }
        }

        await tx.user.update({ where: { id: userId }, data });
        await tx.auditLog.create({
          data: {
            actorId: by.actorId,
            action: CONSOLE_PROFILE_ACTION.reset,
            targetType: "User",
            targetId: userId,
            // The field alone, as for an update: neither the old name, handle
            // or picture, nor the new value (a handle is still a name).
            metadata: { field },
          },
        });
        return {
          ok: true,
          value,
          clearedAvatar: field === "avatar" ? before.avatarUrl : null,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) return { ok: false, reason: "USERNAME_TAKEN" };
      throw error;
    }
  },

  /** How many accounts an announcement would reach: the figure asked to be confirmed. */
  async countForAudience(audience: AnnouncementAudience, now: Date = new Date()): Promise<number> {
    return prisma.user.count({ where: announcementAudienceWhere(audience, now) });
  },

  /** The accounts an announcement goes to, each once. */
  async idsForAudience(audience: AnnouncementAudience, now: Date = new Date()): Promise<string[]> {
    const rows = await prisma.user.findMany({
      where: announcementAudienceWhere(audience, now),
      orderBy: { id: "asc" },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },
};
