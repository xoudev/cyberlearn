import { prisma } from "../../prisma.js";
import { logger, errorMessage } from "@cyberlearn/lib/logger";
import { classRepository } from "../class.repository.js";
import {
  CONSOLE_TARGET,
  profileOpensTo,
  type ConsoleTarget,
  type ProfileAccess,
  type ProfilePreviewCard,
} from "./user-types.js";

export const userProfileMethods = {
  /**
   * Creates or refreshes the application profile associated with a Supabase
   * identity, and takes up any class invitation waiting on the address.
   *
   * Redemption lives here rather than in a sign-in route because this is the
   * one place a profile is provisioned, and a route that forgot to call it
   * would leave someone invited forever - looking at a product that never
   * mentions the class they were told they were in. It is a single indexed
   * probe that returns nothing for almost everyone, and it is on the sign-in
   * path, so it stays a probe: no mail, no second round trip.
   *
   * Its failure is swallowed. An invitation is a courtesy; being unable to
   * redeem one is not a reason to refuse somebody their session.
   *
   * The identity's picture (GitHub's, for a linked account) fills an avatar
   * that is still empty and nothing more. It used to be written at every
   * sign-in, over whatever the learner had picked at sign-up or uploaded since:
   * their choice lasted until the next time they signed in.
   *
   * A sign-in moves lastActiveAt, the clock of the inactivity notice, unless a
   * streak is running. The same column is the streak's last active day (the
   * lesson, the daily recall and the challenges read it as such), and a
   * sign-in is not an activity of the streak. Written at the sign-in, it made
   * the day count before anything was done: the lesson finished afterwards
   * found the day already taken and left the streak where it was, and the
   * nightly check kept alive a streak nobody had worked on. A running streak
   * is recent by construction (the nightly check breaks one that has gone two
   * days without activity), so the notice, which waits for two years, loses
   * nothing by it. A streak that is broken, or that never started, leaves the
   * column to the sign-in as it always did.
   */
  async upsertFromAuth(input: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
  }) {
    const {
      avatarUrl: storedAvatar,
      streakDays,
      ...profile
    } = await prisma.user.upsert({
      where: { id: input.id },
      create: input,
      update: { email: input.email },
      select: { username: true, role: true, avatarUrl: true, streakDays: true },
    });

    // Guarded in the statement: a lesson that starts a streak between the read
    // above and this write wins, and the day stays the lesson's.
    if (streakDays === 0) {
      await prisma.user.updateMany({
        where: { id: input.id, streakDays: 0 },
        data: { lastActiveAt: new Date() },
      });
    }

    // Only when there is something to fill, which is rare once a profile
    // exists, and guarded in the statement so a choice made in between stands.
    if (input.avatarUrl && storedAvatar === null) {
      await prisma.user.updateMany({
        where: { id: input.id, avatarUrl: null },
        data: { avatarUrl: input.avatarUrl },
      });
    }

    try {
      await classRepository.redeemInvitationsForEmail(input.id, input.email);
    } catch (error) {
      logger.error(
        { scope: "auth", err: errorMessage(error) },
        "class invitation redemption failed",
      );
    }

    return profile;
  },

  /** Role lookup used by authenticated server guards. */
  async findRoleById(userId: string) {
    return prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  },

  /** Role lookup used before an admin password session is accepted. */
  async findRoleByEmail(email: string) {
    return prisma.user.findUnique({ where: { email }, select: { role: true } });
  },

  /**
   * The account a console gesture acts on: the address its notice goes to,
   * the name it greets, the handle or address the form asks to type back, and
   * the role the guards check. Null when there is no such account.
   */
  async findConsoleTarget(userId: string): Promise<ConsoleTarget | null> {
    return prisma.user.findUnique({ where: { id: userId }, select: CONSOLE_TARGET });
  },

  /** The account's address, or null when there is no such account. */
  async findEmailById(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    return user?.email ?? null;
  },

  /**
   * What the sign-up steps read of the account: the handle (null until step 1
   * is done), the name shown, the bio and the avatar. Null when there is no
   * such account.
   */
  async findOnboardingProfile(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, displayName: true, bio: true, avatarUrl: true },
    });
  },

  /** The id of the account that holds this handle, or null when it is free. */
  async findIdByUsername(username: string): Promise<string | null> {
    const user = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    return user?.id ?? null;
  },

  /**
   * Step 1 of the sign-up: the handle, the name shown and the bio, with the
   * preferences row every account needs from then on, in one transaction.
   * Throws the unique-constraint error (P2002) when somebody took the handle
   * since it was checked; the caller says so.
   */
  async saveOnboardingProfile(
    userId: string,
    profile: { username: string; displayName: string; bio: string | null },
  ): Promise<void> {
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: profile }),
      prisma.userPreferences.upsert({
        where: { userId },
        create: { userId },
        update: {},
      }),
    ]);
  },

  /** Step 2 of the sign-up: the avatar the account picked. */
  async setAvatarUrl(userId: string, avatarUrl: string): Promise<void> {
    await prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
  },

  /** Minimal user data needed for XP + streak computation on lesson completion. */
  async findForGamification(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        xpTotal: true,
        level: true,
        streakDays: true,
        longestStreak: true,
        streakFreezes: true,
        lastActiveAt: true,
      },
    });
  },

  /**
   * Full profile data for authenticated user's own profile page.
   *
   * `lessonProgress` is the twenty latest lessons, for the Activité list;
   * `counts.lessons` is how many were completed. The page printed the list's
   * length, so a learner past twenty lessons read "20" on their own profile
   * and the real figure on /u/<them> and in the app (same count as
   * `findPublicProfile`).
   */
  async findProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferences: true,
        badges: {
          include: { badge: true },
          orderBy: { earnedAt: "desc" },
        },
        lessonProgress: {
          where: { status: "COMPLETED" },
          select: {
            lessonId: true,
            completedAt: true,
            lesson: { select: { title: true, slug: true, category: true, xpReward: true } },
          },
          orderBy: { completedAt: "desc" },
          take: 20,
        },
        _count: { select: { lessonProgress: { where: { status: "COMPLETED" } } } },
      },
    });
    if (!user) return null;
    const { _count: count, ...profile } = user;
    return { ...profile, counts: { lessons: count.lessonProgress } };
  },

  /**
   * A profile as somebody else reads it.
   *
   * "Profil public" off closes the page to the platform - but a friend is not
   * the platform. Everywhere else, a private profile means "the people I
   * accepted, and nobody else"; here it used to mean "nobody", which turned
   * every link the friends panel draws into a 404 and left a friendship with
   * nothing behind it. A friendship is two-sided - one asked, the other said
   * yes - so it is the one relation that can open this page without anybody
   * being shown to someone they did not agree to.
   *
   * A pending request opens nothing. Asking is not being accepted, and a
   * stranger who could read a private profile by pressing "ajouter" would have
   * turned the setting off for everyone.
   *
   * Returns null when there is no such user, or when the viewer may not read
   * it - the caller cannot tell the two apart, and should not: "this account
   * is private" and "there is no such account" leak the same thing.
   */
  async findPublicProfile(username: string, viewerId: string | null = null) {
    const user = await prisma.user.findUnique({
      where: { username },
      include: {
        preferences: { select: { publicProfile: true } },
        // Every badge, not the dozen the page lists (listedBadges cuts it
        // where it is drawn): the app's profile has always received them all,
        // and an app already installed counts them off this list.
        badges: {
          include: { badge: true },
          orderBy: { earnedAt: "desc" },
        },
        lessonProgress: {
          where: { status: "COMPLETED" },
          select: {
            completedAt: true,
            lesson: { select: { title: true, slug: true, category: true } },
          },
          orderBy: { completedAt: "desc" },
          take: 10,
        },
        // The portfolio: what is finished, and what proves it.
        pathProgress: {
          where: { status: "COMPLETED" },
          select: {
            completedAt: true,
            path: { select: { title: true, slug: true, category: true } },
          },
          orderBy: { completedAt: "desc" },
        },
        certificates: {
          where: { revokedAt: null },
          select: {
            publicId: true,
            issuedAt: true,
            score: true,
            path: { select: { title: true, slug: true, category: true } },
          },
          orderBy: { issuedAt: "desc" },
        },
        challengeProgress: {
          where: { status: "COMPLETED" },
          select: {
            completedAt: true,
            challenge: { select: { title: true, slug: true, difficulty: true, category: true } },
          },
          orderBy: { completedAt: "desc" },
          take: 30,
        },
        // The lists above stop at a few rows; the figures are counted. The
        // strip used to print the lists' lengths, so nobody had more than 10
        // lessons or 30 challenges.
        _count: {
          select: {
            badges: true,
            lessonProgress: { where: { status: "COMPLETED" } },
            challengeProgress: { where: { status: "COMPLETED" } },
            certificates: { where: { revokedAt: null } },
            pathProgress: { where: { status: "COMPLETED" } },
          },
        },
      },
    });
    if (!user) return null;
    if (!(await profileOpensTo(user, viewerId))) return null;

    // The skills line counts lessons finished by category: a count per
    // category, rather than every row of a long progress.
    const counted = await prisma.lesson.groupBy({
      by: ["category"],
      where: { progress: { some: { userId: user.id, status: "COMPLETED" } } },
      _count: { _all: true },
    });
    const { _count: count, ...profile } = user;
    return {
      ...profile,
      lessonsByCategory: counted.map((row) => ({ category: row.category, count: row._count._all })),
      counts: {
        badges: count.badges,
        lessons: count.lessonProgress,
        challenges: count.challengeProgress,
        certificates: count.certificates,
        paths: count.pathProgress,
      },
    };
  },

  /**
   * How /u/<username> opens for this reader: "closed" when it does not (no
   * such account, or a private one the reader is not let into - the two are
   * not told apart), otherwise whether it is public or a private profile the
   * reader was let into. The id and the setting, then the friendship only for
   * a private one: the layout's and the metadata's light question, which
   * also decides whether search engines may index the page.
   */
  async profileAccess(username: string, viewerId: string | null): Promise<ProfileAccess> {
    const owner = await prisma.user.findUnique({
      where: { username },
      select: { id: true, preferences: { select: { publicProfile: true } } },
    });
    if (owner === null || !(await profileOpensTo(owner, viewerId))) return "closed";
    return owner.preferences?.publicProfile === false ? "private" : "public";
  },

  /**
   * A profile's link preview, as anybody receives it: a shared link is read
   * by whoever it is pasted to, and by crawlers, never as a friend. Null for
   * a missing or private profile, which previews without a name.
   */
  async findPreviewCard(username: string): Promise<ProfilePreviewCard | null> {
    const owner = await prisma.user.findUnique({
      where: { username },
      select: {
        username: true,
        displayName: true,
        xpTotal: true,
        streakDays: true,
        preferences: { select: { publicProfile: true } },
        _count: { select: { badges: true } },
      },
    });
    if (owner?.username == null || owner.preferences?.publicProfile === false) return null;
    return {
      username: owner.username,
      displayName: owner.displayName,
      xpTotal: owner.xpTotal,
      streakDays: owner.streakDays,
      badges: owner._count.badges,
    };
  },

  /**
   * Whether findPublicProfile would return something for this reader, without
   * reading the profile: the id and the "profil public" setting, then the
   * friendship only for a private one.
   *
   * For /u/<username>'s layout, which has to answer the 404 before anything is
   * streamed and so runs above the skeleton - which is also where Next stops
   * when it prefetches a link. Every profile link on a screen (the leaderboard,
   * the forum) prefetches, so the layout's question has to stay this cheap;
   * the full read stays in the page, behind the skeleton.
   */
  async isProfileOpenTo(username: string, viewerId: string | null): Promise<boolean> {
    return (await userProfileMethods.profileAccess(username, viewerId)) !== "closed";
  },

  /**
   * Which of these people's profiles the viewer would be let into: the rule
   * of findPublicProfile (public, their own, or an accepted friend's), for a
   * page that names many people at once and links only the names that open.
   * A link that lands on a 404 is worse than a name that is not a link.
   *
   * Two reads at most, whatever the number of people: the preferences, then
   * the friendships of the private ones only.
   */
  async profilesOpenTo(viewerId: string, userIds: readonly string[]): Promise<Set<string>> {
    const open = new Set<string>();
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return open;

    const people = await prisma.user.findMany({
      where: { id: { in: ids }, username: { not: null } },
      select: { id: true, preferences: { select: { publicProfile: true } } },
    });
    const closed: string[] = [];
    for (const person of people) {
      if (person.id === viewerId || person.preferences?.publicProfile !== false)
        open.add(person.id);
      else closed.push(person.id);
    }
    if (closed.length === 0) return open;

    const friendships = await prisma.friendship.findMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { userAId: viewerId, userBId: { in: closed } },
          { userBId: viewerId, userAId: { in: closed } },
        ],
      },
      select: { userAId: true, userBId: true },
    });
    for (const row of friendships) open.add(row.userAId === viewerId ? row.userBId : row.userAId);
    return open;
  },

  /**
   * Which of these auth ids already have a profile. A sign-up gets its row at
   * its first sign-in, so an address never confirmed has none.
   */
  async existingIds(ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  },

  /** The account's own columns, for its GDPR export (rgpd/build-export.ts); null once it is gone. */
  async exportProfileFor(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        xpTotal: true,
        level: true,
        streakDays: true,
        lastActiveAt: true,
        createdAt: true,
      },
    });
  },

  /** What the locker shows of its owner: the figures its conditions read, and the identity of its preview. */
  async findLockerIdentity(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        xpTotal: true,
        streakDays: true,
        username: true,
        displayName: true,
        avatarUrl: true,
      },
    });
  },

  /** The names a page signs somebody's card with: the @handle, else the display name. */
  async findHandle(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: { username: true, displayName: true },
    });
  },

  /**
   * The accounts that can follow a class. Assigning a student there would hand
   * them their classmates' progress, so they are not offered.
   */
  async findTeacherPool() {
    return prisma.user.findMany({
      where: { role: { in: ["TEACHER", "ADMIN"] } },
      orderBy: { displayName: "asc" },
      select: { id: true, displayName: true, email: true, role: true },
    });
  },

  /**
   * Every account, for a picker that filters in the browser. A school is
   * hundreds of people, not millions; the day that stops being true this
   * becomes a server search.
   */
  async findDirectory() {
    return prisma.user.findMany({
      orderBy: { displayName: "asc" },
      select: { id: true, displayName: true, username: true, email: true, role: true },
    });
  },

  /** Who the console's shell shows as signed in. */
  async findShellIdentity(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: { username: true, displayName: true, avatarUrl: true },
    });
  },

  /** Display name alone, for class assignment notices. */
  async findDisplayName(id: string): Promise<string | null> {
    const row = await prisma.user.findUnique({
      where: { id },
      select: { displayName: true },
    });
    return row?.displayName ?? null;
  },

  /** Contact fields read when sending an account deletion confirmation email. */
  async findDeletionContact(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, displayName: true },
    });
  },

  /** Profile fields shown in the learner settings drawer. */
  async findProfileSettings(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: { username: true, displayName: true, bio: true, avatarUrl: true },
    });
  },

  /** Accounts with an active streak older than the grace cutoff (nightly streak-reset cron). */
  async findStreakCandidates(cutoff: Date) {
    return prisma.user.findMany({
      where: { streakDays: { gt: 0 }, lastActiveAt: { lt: cutoff } },
      select: {
        id: true,
        streakDays: true,
        longestStreak: true,
        streakFreezes: true,
        lastActiveAt: true,
      },
    });
  },

  /** Consumes one streak freeze and advances lastActiveAt to the frozen day. */
  async applyStreakFreeze(id: string, freezes: number, frozenDay: string | null) {
    return prisma.user.update({
      where: { id },
      data: {
        streakFreezes: freezes,
        ...(frozenDay ? { lastActiveAt: new Date(`${frozenDay}T12:00:00Z`) } : {}),
      },
    });
  },

  /** Resets streakDays to zero for the given account IDs. */
  async resetStreaks(ids: string[]) {
    return prisma.user.updateMany({
      where: { id: { in: ids } },
      data: { streakDays: 0 },
    });
  },

  /** Resolves accounts by exact email list (used for class roster imports). */
  async findByEmails(emails: string[]): Promise<{ id: string; email: string }[]> {
    if (emails.length === 0) return [];
    return prisma.user.findMany({
      where: { email: { in: emails } },
      select: { id: true, email: true },
    });
  },

  /** Resolves accounts by exact username list (used for class roster imports). */
  async findByUsernames(handles: string[]): Promise<{ id: string; username: string | null }[]> {
    if (handles.length === 0) return [];
    return prisma.user.findMany({
      where: { username: { in: handles } },
      select: { id: true, username: true },
    });
  },

  /** Reads recipients' contact and email-notification preferences for bulk notices. */
  async findNotificationTargets(userIds: string[]) {
    if (userIds.length === 0) return [];
    return prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        email: true,
        displayName: true,
        preferences: { select: { emailNotifications: true } },
      },
    });
  },
};
