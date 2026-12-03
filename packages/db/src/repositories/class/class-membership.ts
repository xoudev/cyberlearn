import { prisma } from "../../prisma.js";
import { LIVE_CLASS_FILTER } from "./class-structure.js";

export const classMembershipMethods = {
  /** The classes a user belongs to, most recently joined first. */
  async findForMember(userId: string) {
    const rows = await prisma.classMember.findMany({
      where: { userId, class: LIVE_CLASS_FILTER },
      orderBy: { joinedAt: "desc" },
      select: {
        joinedAt: true,
        class: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            teachers: {
              orderBy: { assignedAt: "asc" },
              select: {
                subject: true,
                teacher: {
                  select: { id: true, username: true, displayName: true, avatarUrl: true },
                },
              },
            },
            promotion: {
              select: {
                id: true,
                name: true,
                startYear: true,
                establishment: { select: { id: true, name: true, city: true } },
              },
            },
            _count: { select: { members: true } },
          },
        },
      },
    });
    return rows.map((r) => ({ ...r.class, joinedAt: r.joinedAt }));
  },

  /**
   * The classes a teacher follows, grouped establishment by establishment and
   * then promotion by promotion.
   *
   * A flat list is fine for one class and useless for twelve across three
   * schools, which is the case this shape exists for. Grouping happens here
   * rather than in the page so the teacher dashboard and any later view agree
   * on the order: establishment by name, most recent intake first, then class.
   */
  async findForTeacher(teacherId: string) {
    const classes = await prisma.class.findMany({
      where: {
        teachers: { some: { teacherId } },
        ...LIVE_CLASS_FILTER,
      },
      orderBy: [
        { promotion: { establishment: { name: "asc" } } },
        { promotion: { startYear: "desc" } },
        { promotion: { name: "asc" } },
        { name: "asc" },
      ],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        _count: { select: { members: true } },
        promotion: {
          select: {
            id: true,
            name: true,
            slug: true,
            startYear: true,
            establishment: { select: { id: true, name: true, slug: true, city: true } },
          },
        },
      },
    });

    const establishments = new Map<
      string,
      {
        id: string;
        name: string;
        slug: string;
        city: string | null;
        promotions: Map<
          string,
          {
            id: string;
            name: string;
            startYear: number | null;
            classes: { id: string; name: string; slug: string; memberCount: number }[];
          }
        >;
      }
    >();

    for (const c of classes) {
      const est = c.promotion.establishment;
      let estEntry = establishments.get(est.id);
      if (!estEntry) {
        estEntry = { ...est, promotions: new Map() };
        establishments.set(est.id, estEntry);
      }
      let promoEntry = estEntry.promotions.get(c.promotion.id);
      if (!promoEntry) {
        promoEntry = {
          id: c.promotion.id,
          name: c.promotion.name,
          startYear: c.promotion.startYear,
          classes: [],
        };
        estEntry.promotions.set(c.promotion.id, promoEntry);
      }
      promoEntry.classes.push({
        id: c.id,
        name: c.name,
        slug: c.slug,
        memberCount: c._count.members,
      });
    }

    // Maps preserve insertion order, and insertion followed the query order.
    return [...establishments.values()].map((e) => ({
      id: e.id,
      name: e.name,
      slug: e.slug,
      city: e.city,
      promotions: [...e.promotions.values()],
    }));
  },

  /**
   * The people in a class, for a caller who is entitled to see them.
   *
   * `viewerId` is not decoration: it is the entitlement check. The query
   * returns nothing unless the viewer is in the class or teaches it, so a
   * caller cannot read a class they merely know the id of.
   */
  async findMembersVisibleTo(classId: string, viewerId: string) {
    const klass = await prisma.class.findFirst({
      where: {
        id: classId,
        ...LIVE_CLASS_FILTER,
        OR: [
          { members: { some: { userId: viewerId } } },
          { teachers: { some: { teacherId: viewerId } } },
        ],
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        teachers: {
          orderBy: { assignedAt: "asc" },
          select: {
            subject: true,
            teacher: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
          },
        },
        members: {
          orderBy: [{ user: { xpTotal: "desc" } }, { joinedAt: "asc" }],
          select: {
            joinedAt: true,
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                level: true,
                xpTotal: true,
                streakDays: true,
                // Read by the teacher view, which leads on how many of a class
                // have opened the site this week - the question a roster is
                // scanned for. Nothing renders it to a classmate.
                lastActiveAt: true,
                preferences: { select: { publicProfile: true } },
              },
            },
          },
        },
      },
    });
    return klass;
  },

  // ─── Admin composition ────────────────────────────────────────────────────

  /**
   * Idempotent: re-adding a member already in the class is a no-op, not an error.
   *
   * Returns the ids actually added rather than how many, because the caller
   * tells each of them they have been enrolled - and someone who was already in
   * the class should not be told again every time an administrator re-pastes the
   * roster. createMany reports a count and not which rows it wrote, so the
   * membership is read first and the difference is what gets inserted.
   *
   * Two administrators pasting the same list at the same moment could both see
   * the same difference and both notify; skipDuplicates keeps the table right,
   * and a duplicate notification is a better failure than a missing one.
   */
  async addMembers(classId: string, userIds: string[]): Promise<string[]> {
    if (userIds.length === 0) return [];

    const existing = await prisma.classMember.findMany({
      where: { classId, userId: { in: userIds } },
      select: { userId: true },
    });
    const already = new Set(existing.map((m) => m.userId));
    const toAdd = userIds.filter((id) => !already.has(id));
    if (toAdd.length === 0) return [];

    await prisma.classMember.createMany({
      data: toAdd.map((userId) => ({ classId, userId })),
      skipDuplicates: true,
    });
    return toAdd;
  },

  // ─── Invitations ──────────────────────────────────────────────────────────

  /**
   * Holds a place in a class for an address with no account yet.
   *
   * Idempotent per address: re-pasting a roster renews the expiry rather than
   * stacking a second row, and an address already invited is not counted as
   * newly invited - the caller only mails the ones it actually created.
   *
   * Addresses that already have an account are not this function's business;
   * the caller resolves those to ids and adds them as members.
   */
  async inviteToClass(
    classId: string,
    emails: string[],
    invitedById: string,
    expiresAt: Date,
  ): Promise<{ created: string[]; renewed: string[] }> {
    if (emails.length === 0) return { created: [], renewed: [] };

    const existing = await prisma.classInvitation.findMany({
      where: { classId, email: { in: emails } },
      select: { email: true },
    });
    const already = new Set(existing.map((i) => i.email));
    const created = emails.filter((e) => !already.has(e));
    const renewed = emails.filter((e) => already.has(e));

    if (created.length > 0) {
      await prisma.classInvitation.createMany({
        data: created.map((email) => ({ classId, email, invitedById, expiresAt })),
        skipDuplicates: true,
      });
    }
    if (renewed.length > 0) {
      // A renewal un-expires and un-accepts: an administrator re-inviting
      // someone is saying the place is open again.
      await prisma.classInvitation.updateMany({
        where: { classId, email: { in: renewed } },
        data: { expiresAt, invitedById, acceptedAt: null },
      });
    }

    return { created, renewed };
  },

  async listPendingInvitations(classId: string) {
    return prisma.classInvitation.findMany({
      where: { classId, acceptedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        createdAt: true,
        expiresAt: true,
        invitedBy: { select: { displayName: true, email: true } },
      },
    });
  },

  async revokeInvitation(invitationId: string): Promise<void> {
    await prisma.classInvitation.deleteMany({ where: { id: invitationId } });
  },

  /**
   * Turns every standing invitation for an address into a membership.
   *
   * Called on sign-in, from the one place that provisions a profile, because
   * the alternative is each sign-in path remembering to - and a path that
   * forgets leaves someone invited forever, looking at a product that never
   * mentions the class they were told they were in.
   *
   * The address is the credential. Supabase has verified it by the time this
   * runs, which is exactly what a token in a link could not promise: a link is
   * forwardable, and whoever opened it would land in a stranger's class with
   * their classmates' names in front of them.
   *
   * Expired rows are left alone rather than deleted - an expiry is a fact about
   * an invitation, and an administrator looking at the class should see that it
   * lapsed rather than find no trace of having sent it.
   */
  async redeemInvitationsForEmail(userId: string, email: string): Promise<string[]> {
    const normalized = email.trim().toLowerCase();
    if (normalized.length === 0) return [];

    const pending = await prisma.classInvitation.findMany({
      where: {
        email: normalized,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
        // An invitation to a class that has since been archived - or whose
        // intake or school has - is not a place to put anyone. The shared
        // filter rather than a fourth copy of the rule: a copy is how this
        // came to read two levels while everything else reads three.
        class: LIVE_CLASS_FILTER,
      },
      select: {
        id: true,
        classId: true,
        class: { select: { name: true } },
      },
    });
    if (pending.length === 0) return [];

    // The mirror of addMembers: one person, several classes. Same reason for
    // reading first - skipDuplicates keeps the table right but reports a count,
    // and what is needed here is which of them are new, so nobody is told twice
    // about a class they were already in.
    const alreadyIn = await prisma.classMember.findMany({
      where: { userId, classId: { in: pending.map((i) => i.classId) } },
      select: { classId: true },
    });
    const known = new Set(alreadyIn.map((m) => m.classId));
    const joined = pending.map((i) => i.classId).filter((id) => !known.has(id));

    if (joined.length > 0) {
      await prisma.classMember.createMany({
        data: joined.map((classId) => ({ classId, userId })),
        skipDuplicates: true,
      });
    }

    await prisma.classInvitation.updateMany({
      where: { id: { in: pending.map((i) => i.id) } },
      data: { acceptedAt: new Date() },
    });

    // The bell, and not an e-mail: the person is signing in as this runs, and
    // the invitation mail already told them which class. A second message about
    // the same fact, delivered while they are looking at the product, is noise.
    const notified = pending.filter((i) => joined.includes(i.classId));
    if (notified.length > 0) {
      await prisma.notification.createMany({
        data: notified.map((i) => ({
          userId,
          type: "CLASS_ENROLLED" as const,
          title: `Tu as rejoint ${i.class.name}`,
          body: "Ton invitation a été acceptée automatiquement à la connexion.",
          actionUrl: "/my-class",
        })),
      });
    }

    return notified.map((i) => i.classId);
  },

  // ─── Assignments ──────────────────────────────────────────────────────────

  /**
   * Whether this account may set work for this class.
   *
   * The web app has no admin gate - a teacher is an ordinary signed-in user
   * there - so every write below is checked against the class tables rather
   * than against a role. A teacher of one class must not be able to set work
   * for another by knowing its id, and an ADMIN is included because the console
   * and the site are the same product to the person using them.
   */
  async canSetWorkFor(userId: string, classId: string): Promise<boolean> {
    const [teaches, user] = await Promise.all([
      prisma.classTeacher.count({ where: { classId, teacherId: userId } }),
      prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    ]);
    return teaches > 0 || user?.role === "ADMIN";
  },

  /**
   * Whether this account teaches a live class or is in one: what opens the
   * classes page, and puts "Mes classes" in the site's sidebar.
   *
   * The entry follows the classes, not the role: a student put in a class had
   * nowhere to see their classmates except their own profile, while the page
   * listing them existed and was closed to them. Archived classes are left out
   * for the reason the pages leave them out: a count that did not would put
   * back the door with an empty room behind it. Same LIVE_CLASS_FILTER as
   * findForTeacher and findForMember, so the door and the room agree.
   */
  async hasLiveClass(userId: string): Promise<boolean> {
    const count = await prisma.class.count({
      where: {
        ...LIVE_CLASS_FILTER,
        OR: [{ teachers: { some: { teacherId: userId } } }, { members: { some: { userId } } }],
      },
    });
    return count > 0;
  },

  /**
   * Whether this account teaches at least one class, archived or not: what
   * makes somebody an author of lessons on the site (the editor's preview).
   */
  async teachesAnyClass(userId: string): Promise<boolean> {
    return (await prisma.classTeacher.count({ where: { teacherId: userId } })) > 0;
  },

  /** Idempotent: assigning a teacher already on the class only updates the subject. */
  async assignTeacher(classId: string, teacherId: string, subject: string | null) {
    await prisma.classTeacher.upsert({
      where: { classId_teacherId: { classId, teacherId } },
      create: { classId, teacherId, subject },
      update: { subject },
    });
  },

  async unassignTeacher(classId: string, teacherId: string) {
    await prisma.classTeacher.deleteMany({ where: { classId, teacherId } });
  },

  async removeMember(classId: string, userId: string) {
    await prisma.classMember.deleteMany({ where: { classId, userId } });
  },

  /**
   * Every class the account belongs to, oldest first, for its GDPR export
   * (rgpd/build-export.ts): the class, its intake, its school, and when they
   * joined. Archived ones are kept (no LIVE_CLASS_FILTER): the row is still
   * held. Not the teachers, nor the other members, who are other people.
   *
   * Not cut: a membership is one row per class, put there by an administrator
   * or an invitation, so the account's list is a handful.
   */
  async exportMembershipsFor(userId: string) {
    return prisma.classMember.findMany({
      where: { userId },
      select: {
        joinedAt: true,
        class: {
          select: {
            name: true,
            promotion: {
              select: { name: true, establishment: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: { joinedAt: "asc" },
    });
  },

  /**
   * A class's progress, for the file its teacher downloads: the students, the
   * work set, and who finished what with which quiz score.
   *
   * `viewerId` is the entitlement, as in findMembersVisibleTo: null unless
   * the viewer teaches this class or is an administrator, and null for an
   * archived class. A member of the class gets nothing: classmates see each
   * other's level on the class page, not each other's scores.
   */
  async findGradebook(classId: string, viewerId: string) {
    const [teaches, viewer] = await Promise.all([
      prisma.classTeacher.count({ where: { classId, teacherId: viewerId } }),
      prisma.user.findUnique({ where: { id: viewerId }, select: { role: true } }),
    ]);
    if (teaches === 0 && viewer?.role !== "ADMIN") return null;

    const klass = await prisma.class.findFirst({
      where: { id: classId, ...LIVE_CLASS_FILTER },
      select: {
        name: true,
        members: {
          orderBy: [{ user: { displayName: "asc" } }, { joinedAt: "asc" }],
          select: {
            user: {
              select: {
                id: true,
                displayName: true,
                username: true,
                level: true,
                xpTotal: true,
                streakDays: true,
                lastActiveAt: true,
              },
            },
          },
        },
        assignments: {
          // Soonest deadline first, as the class page lists the work.
          orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
          select: { lessonId: true, dueAt: true, lesson: { select: { title: true } } },
        },
      },
    });
    if (!klass) return null;

    const userIds = klass.members.map((m) => m.user.id);
    const lessonIds = klass.assignments.map((a) => a.lessonId);
    const [completions, totals] = await Promise.all([
      userIds.length === 0 || lessonIds.length === 0
        ? []
        : prisma.userLessonProgress.findMany({
            where: { status: "COMPLETED", userId: { in: userIds }, lessonId: { in: lessonIds } },
            select: {
              userId: true,
              lessonId: true,
              completedAt: true,
              quizCorrect: true,
              quizTotal: true,
            },
          }),
      userIds.length === 0
        ? []
        : prisma.userLessonProgress.groupBy({
            by: ["userId"],
            where: { status: "COMPLETED", userId: { in: userIds } },
            _count: { lessonId: true },
          }),
    ]);
    const completedByUser = new Map(totals.map((t) => [t.userId, t._count.lessonId]));

    return {
      name: klass.name,
      students: klass.members.map((m) => ({
        ...m.user,
        completedLessons: completedByUser.get(m.user.id) ?? 0,
      })),
      work: klass.assignments.map((a) => ({
        lessonId: a.lessonId,
        title: a.lesson.title,
        dueAt: a.dueAt,
      })),
      completions,
    };
  },

  /** How many lessons each member of these classes has completed: one grouped count rather than a query per class. */
  async countCompletedLessonsByMember(
    classIds: string[],
  ): Promise<{ userId: string; completed: number }[]> {
    const rows = await prisma.userLessonProgress.groupBy({
      by: ["userId"],
      where: {
        status: "COMPLETED",
        user: { classMemberships: { some: { classId: { in: classIds } } } },
      },
      _count: { lessonId: true },
    });
    return rows.map((row) => ({ userId: row.userId, completed: row._count.lessonId }));
  },
};
