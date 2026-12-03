import { AUDIT_ACTION } from "../audit-actions.js";
import { prisma } from "../prisma.js";
import type { ContentStatus, Prisma, ProgressStatus } from "@prisma/client";
import { planPathLessons, POSITION_PARKING } from "./path-lessons.js";

/** The global client or a transaction's: both have the models. */
type Db = Prisma.TransactionClient;

/**
 * What the open catalogue of paths is, in one place.
 *
 * Published was the whole rule while every path belonged to everyone. It
 * stopped being so the moment a teacher could build one for their classes: a
 * CLASS path is PUBLISHED - a class has to be able to open it - and it is not
 * catalogue content. Anything that counts, ranks or recommends paths to the
 * platform at large reads this, so a class's path cannot turn up in the public
 * list, in the platform's figures, or in somebody else's recommendations.
 *
 * The lessons learned this the hard way one release earlier; see
 * CATALOGUE_LESSON, which this deliberately mirrors.
 */
export const CATALOGUE_PATH = {
  status: "PUBLISHED",
  audience: "CATALOGUE",
} as const satisfies Prisma.PathWhereInput;

/**
 * Which of a path's lessons count as its missions: the published ones.
 *
 * A link can point at a lesson nobody may open: the catalogue sync links a
 * lesson imported as a draft, and archiving a lesson leaves its links behind.
 * Counted, that lesson was a mission the map offered and the lesson page
 * refused, one the path could never be finished without, and a recap handed
 * out on the module's sheet. Every read of a path's lessons applies this, the
 * rule the lesson page's own reading of its path (findPathContexts) applies.
 */
export const PUBLISHED_PATH_LESSON = {
  lesson: { status: "PUBLISHED" },
} as const satisfies Prisma.PathLessonWhereInput;

/**
 * What one person may open: the catalogue, plus the paths built for the classes
 * they are in or teach.
 *
 * Scoped by the caller's own id rather than by a role, like every other class
 * read: Prisma connects as the table owner and bypasses RLS, so the policy on
 * public.paths is a second line of defence over the Data API and this where
 * clause is the one doing the work.
 */
export function pathsVisibleTo(userId: string): Prisma.PathWhereInput {
  return {
    status: "PUBLISHED",
    OR: [
      { audience: "CATALOGUE" },
      {
        classLinks: {
          some: {
            class: {
              OR: [
                { members: { some: { userId } } },
                { teachers: { some: { teacherId: userId } } },
              ],
            },
          },
        },
      },
    ],
  };
}

export const pathRepository = {
  /**
   * A published path this reader may open, by slug.
   *
   * The reader is not decoration: a CLASS path is published, so "published"
   * alone would hand it to anyone who guessed the slug.
   */
  async findBySlug(slug: string, viewerId: string) {
    return prisma.path.findFirst({
      where: { slug, ...pathsVisibleTo(viewerId) },
      select: { id: true, slug: true, title: true, category: true },
    });
  },

  async findProgress(userId: string, pathId: string) {
    return prisma.userPathProgress.findUnique({
      where: { userId_pathId: { userId, pathId } },
      select: { id: true, status: true, certificateId: true },
    });
  },

  async upsertProgress(data: {
    userId: string;
    pathId: string;
    status: ProgressStatus;
    completedAt?: Date;
  }) {
    return prisma.userPathProgress.upsert({
      where: { userId_pathId: { userId: data.userId, pathId: data.pathId } },
      create: {
        userId: data.userId,
        pathId: data.pathId,
        status: data.status,
        completedAt: data.completedAt ?? null,
      },
      update: { status: data.status, completedAt: data.completedAt ?? null },
    });
  },

  async linkCertificate(userId: string, pathId: string, certificateId: string) {
    return prisma.userPathProgress.update({
      where: { userId_pathId: { userId, pathId } },
      data: { status: "COMPLETED", completedAt: new Date(), certificateId },
    });
  },

  /**
   * The catalogue paths that contain a lesson, for certificate emission.
   *
   * Catalogue only, deliberately. A certificate carries the platform's name and
   * is verifiable at a public URL; a path a teacher assembled for one class is
   * teaching material, not a credential the platform is willing to vouch for.
   * Finishing one still earns the XP of every lesson in it.
   */
  async findPublishedPathsForLesson(
    lessonId: string,
  ): Promise<{ id: string; slug: string; title: string }[]> {
    const rows = await prisma.pathLesson.findMany({
      where: { lessonId, path: CATALOGUE_PATH },
      select: { path: { select: { id: true, slug: true, title: true } } },
    });
    return rows.map((r) => r.path);
  },

  /**
   * What a module's revision sheet is cut from: the path's modules and its
   * lessons in order, each with its module, for the reader who may open the
   * path. The lessons' text is fetched apart, for the one module asked.
   */
  async findSheetOutline(slug: string, viewerId: string) {
    return prisma.path.findFirst({
      where: { slug, ...pathsVisibleTo(viewerId) },
      select: {
        slug: true,
        title: true,
        modules: {
          orderBy: { position: "asc" },
          select: { id: true, position: true, title: true, description: true },
        },
        lessons: {
          orderBy: { position: "asc" },
          where: PUBLISHED_PATH_LESSON,
          select: { lessonId: true, moduleId: true },
        },
      },
    });
  },

  /** Returns the IDs of all required lessons in a path: its published ones. */
  async findLessonIds(pathId: string): Promise<string[]> {
    const rows = await prisma.pathLesson.findMany({
      where: { pathId, ...PUBLISHED_PATH_LESSON },
      select: { lessonId: true },
    });
    return rows.map((r) => r.lessonId);
  },

  /**
   * Returns the count of COMPLETED lessons for a user within a specific path,
   * among its published ones: a lesson finished before it was archived would
   * otherwise make up for one still to do.
   */
  async countCompletedLessons(userId: string, pathId: string): Promise<number> {
    return prisma.userLessonProgress.count({
      where: {
        userId,
        status: "COMPLETED",
        lesson: { status: "PUBLISHED", pathLessons: { some: { pathId } } },
      },
    });
  },

  /**
   * The paths an account opened, for its page in the console: where each one
   * stands, its missions done out of its published ones, and whether it gave
   * a certificate. Newest first. A path's progress row is written when its
   * page is first opened, so these are the paths somebody started.
   */
  async findProgressForConsole(userId: string) {
    const rows = await prisma.userPathProgress.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      select: {
        status: true,
        startedAt: true,
        completedAt: true,
        certificateId: true,
        path: {
          select: {
            id: true,
            title: true,
            slug: true,
            _count: { select: { lessons: { where: PUBLISHED_PATH_LESSON } } },
          },
        },
      },
    });
    const completed = await Promise.all(
      rows.map((row) => this.countCompletedLessons(userId, row.path.id)),
    );
    return rows.map((row, index) => ({
      pathId: row.path.id,
      title: row.path.title,
      slug: row.path.slug,
      status: row.status,
      startedAt: row.startedAt,
      completedAt: row.completedAt,
      hasCertificate: row.certificateId !== null,
      lessonCount: row.path._count.lessons,
      completedLessons: completed[index] ?? 0,
    }));
  },

  /**
   * Whether the user has completed all the published lessons of a path.
   *
   * A path with none left is never complete. Its links can all point at drafts
   * (the sync links lessons imported as drafts, and nothing stops the path
   * being published before them) or at archived lessons; read as "nothing left
   * to do", it opened the exam and issued a verifiable certificate for zero
   * lessons to anyone who asked. This is the gate the exam, the claim and the
   * certificate itself read, so it refuses rather than the screens alone.
   */
  async areLessonsComplete(userId: string, pathId: string): Promise<boolean> {
    const [total, completed] = await Promise.all([
      this.findLessonIds(pathId),
      this.countCompletedLessons(userId, pathId),
    ]);
    return total.length > 0 && completed >= total.length;
  },

  // ── Console reads ───────────────────────────────────────────────────────────

  /**
   * The catalogue paths among these ids, with the refCode the audit names
   * them by. A teacher's class path is left out: a catalogue lesson put in it
   * would be promised to people who cannot open it.
   */
  async findCatalogueRefCodes(ids: readonly string[]): Promise<{ id: string; refCode: string }[]> {
    if (ids.length === 0) return [];
    return prisma.path.findMany({
      where: { id: { in: [...ids] }, audience: "CATALOGUE" },
      select: { id: true, refCode: true },
    });
  },

  /**
   * The paths the console offers to put a lesson in, by refCode: the
   * catalogue's, archives left aside, and those the lesson is already in
   * (`keep`) even if archived since. A teacher's class path is never offered.
   */
  async findCatalogueOptions(
    keep: readonly string[] = [],
  ): Promise<{ id: string; refCode: string; title: string; status: ContentStatus }[]> {
    return prisma.path.findMany({
      where: {
        audience: "CATALOGUE",
        OR: [{ status: { not: "ARCHIVED" } }, { id: { in: [...keep] } }],
      },
      orderBy: { refCode: "asc" },
      select: { id: true, refCode: true, title: true, status: true },
    });
  },

  /** The refCodes of the lessons that come before this place in a path, whatever their state. */
  async findRefCodesBefore(pathId: string, position: number): Promise<string[]> {
    const rows = await prisma.pathLesson.findMany({
      where: { pathId, position: { lt: position } },
      select: { lesson: { select: { refCode: true } } },
    });
    return rows.map((row) => row.lesson.refCode);
  },

  /**
   * A path's refCode and those of every lesson it holds, recaps and drafts
   * included: the refCode the console proposes for a lesson added at its end
   * is drawn from them (nextPathLessonNumber).
   */
  async findLessonRefCodes(
    pathId: string,
  ): Promise<{ refCode: string; lessonRefCodes: string[] } | null> {
    const path = await prisma.path.findUnique({
      where: { id: pathId },
      select: { refCode: true, lessons: { select: { lesson: { select: { refCode: true } } } } },
    });
    if (!path) return null;
    return {
      refCode: path.refCode,
      lessonRefCodes: path.lessons.map((link) => link.lesson.refCode),
    };
  },

  // ── Console writes ──────────────────────────────────────────────────────────
  //
  // They run inside the caller's transaction, which also writes the path or
  // the lesson and the audit line, so they take its client as last argument.

  /**
   * Gives a path exactly these lessons, in this order.
   *
   * A lesson already in the path keeps its module and isRequired, unless it
   * was moved into the middle of another module, which it then joins; a new
   * one joins its neighbour's module (planPathLessons). Positions are 1-based,
   * as the sync writes them. Lessons left out are unlinked.
   */
  async replaceLessons(
    pathId: string,
    orderedLessonIds: readonly string[],
    db: Db = prisma,
  ): Promise<void> {
    const existing = await db.pathLesson.findMany({
      where: { pathId },
      orderBy: { position: "asc" },
      select: { lessonId: true, moduleId: true, isRequired: true },
    });
    const plan = planPathLessons(existing, orderedLessonIds);

    await db.pathLesson.deleteMany({
      where: { pathId, lessonId: { notIn: [...orderedLessonIds] } },
    });
    await db.pathLesson.updateMany({
      where: { pathId },
      data: { position: { increment: POSITION_PARKING } },
    });
    for (const row of plan) {
      await db.pathLesson.upsert({
        where: { pathId_lessonId: { pathId, lessonId: row.lessonId } },
        create: { pathId, ...row },
        // Never isRequired: the console does not edit it.
        update: { position: row.position, moduleId: row.moduleId },
      });
    }
  },

  /**
   * Adds a lesson at the end of a path, after its last lesson.
   *
   * It is filed under `moduleId` when given, a module of this path, and under
   * the path's last module otherwise; a path without modules leaves it null.
   * A lesson already in the path stays where it is.
   */
  async attachLesson(
    pathId: string,
    lessonId: string,
    db: Db = prisma,
    moduleId?: string,
  ): Promise<void> {
    // One query after the other: they share the caller's transaction.
    const last = await db.pathLesson.findFirst({
      where: { pathId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const chosen =
      moduleId === undefined
        ? null
        : await db.pathModule.findFirst({ where: { id: moduleId, pathId }, select: { id: true } });
    const module =
      chosen ??
      (await db.pathModule.findFirst({
        where: { pathId },
        orderBy: { position: "desc" },
        select: { id: true },
      }));
    // After the last lesson, whether the path starts at 1 as the sync writes
    // it or at 0 as the console used to.
    const position = (last?.position ?? 0) + 1;
    await db.pathLesson.upsert({
      where: { pathId_lessonId: { pathId, lessonId } },
      create: { pathId, lessonId, position, moduleId: module?.id ?? null },
      update: {},
    });
  },

  /**
   * Takes a lesson out of a path and closes the gap it leaves, so the lessons
   * after it keep following each other.
   */
  async detachLesson(pathId: string, lessonId: string, db: Db = prisma): Promise<void> {
    const link = await db.pathLesson.findUnique({
      where: { pathId_lessonId: { pathId, lessonId } },
      select: { position: true },
    });
    if (!link) return;
    await db.pathLesson.delete({ where: { pathId_lessonId: { pathId, lessonId } } });
    // Parked first: shifting the tail down one row at a time would land a
    // lesson on the position the next one still holds.
    await db.pathLesson.updateMany({
      where: { pathId, position: { gt: link.position } },
      data: { position: { increment: POSITION_PARKING } },
    });
    await db.pathLesson.updateMany({
      where: { pathId, position: { gt: POSITION_PARKING } },
      data: { position: { decrement: POSITION_PARKING + 1 } },
    });
  },

  /** Every path the account started, for its GDPR export (rgpd/build-export.ts). */
  async exportProgressFor(userId: string) {
    return prisma.userPathProgress.findMany({
      where: { userId },
      select: {
        status: true,
        startedAt: true,
        completedAt: true,
        path: { select: { title: true, slug: true } },
      },
    });
  },

  /**
   * The paths page of one reader: the catalogue, plus the paths built for
   * their own classes. A CLASS path is published, so status alone would hand
   * every class's work to everyone.
   */
  async findCollectionFor(userId: string) {
    return prisma.path.findMany({
      where: pathsVisibleTo(userId),
      include: {
        lessons: {
          orderBy: { position: "asc" },
          // The missions the path page draws: a draft or an archived lesson
          // still linked to a path is neither counted nor offered as the next.
          where: PUBLISHED_PATH_LESSON,
          include: {
            lesson: {
              select: {
                id: true,
                slug: true,
                title: true,
                estimatedMinutes: true,
                xpReward: true,
              },
            },
          },
        },
        // Whether a final exam waits once every mission is done: the hero's
        // button leads there rather than to the path a second time.
        quiz: { select: { isActive: true } },
      },
      orderBy: { publishedAt: "desc" },
    });
  },

  /**
   * Where a reader stands on each path they started, with the certificate's
   * public id, so a certified path's card opens the certificate itself rather
   * than the path again.
   */
  async findProgressWithCertificates(userId: string) {
    return prisma.userPathProgress.findMany({
      where: { userId },
      select: { pathId: true, status: true, certificate: { select: { publicId: true } } },
    });
  },

  /** A path this reader may open, by its slug, as the exam page names it. */
  async findVisibleBySlug(slug: string, userId: string) {
    return prisma.path.findFirst({
      where: { slug, ...pathsVisibleTo(userId) },
      select: { id: true, slug: true, title: true, refCode: true },
    });
  },

  /** The published paths a badge's criterion may name. */
  async findPublishedOptions() {
    return prisma.path.findMany({
      where: { status: "PUBLISHED" },
      select: { id: true, title: true, slug: true },
      orderBy: { title: "asc" },
    });
  },

  /** Every path's reference code, to number the next one. */
  async findAllRefCodes() {
    return prisma.path.findMany({ select: { refCode: true } });
  },

  /** One path as its edit form reads it, with its lessons in order. */
  async findForEdit(id: string) {
    return prisma.path.findUnique({
      where: { id },
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        track: true,
        difficulty: true,
        estimatedHours: true,
        coverImageUrl: true,
        status: true,
        avgRating: true,
        ratingsCount: true,
        lessons: {
          orderBy: { position: "asc" },
          select: {
            position: true,
            lesson: {
              select: {
                id: true,
                refCode: true,
                title: true,
                category: true,
                difficulty: true,
                estimatedMinutes: true,
                xpReward: true,
              },
            },
          },
        },
      },
    });
  },

  /** A path's name and address, for the page that composes its exam. */
  async findTitleById(id: string) {
    return prisma.path.findUnique({
      where: { id },
      select: { id: true, title: true, slug: true },
    });
  },

  /**
   * A path's own page, for a reader who may open it. Not findUnique on the
   * slug: a CLASS path is published, so the reader is part of the question.
   * findUnique takes only unique fields, which is how the entitlement would
   * have been left out.
   */
  async findDetailFor(slug: string, userId: string) {
    return prisma.path.findFirst({
      where: { slug, ...pathsVisibleTo(userId) },
      include: {
        modules: {
          orderBy: { position: "asc" },
          select: { id: true, position: true, title: true, description: true },
        },
        lessons: {
          orderBy: { position: "asc" },
          // Its published lessons only, as the lesson page reads the path: a
          // draft or an archived lesson still linked here was a mission the map
          // offered and the lesson page answered with a 404, and one the path
          // could never be finished without.
          where: PUBLISHED_PATH_LESSON,
          include: {
            lesson: {
              select: {
                id: true,
                slug: true,
                title: true,
                description: true,
                difficulty: true,
                estimatedMinutes: true,
                xpReward: true,
              },
            },
          },
        },
      },
    });
  },

  /** A reader's progress on a path, opened as in progress the first time they visit it. */
  async openProgress(userId: string, pathId: string) {
    return prisma.userPathProgress.upsert({
      where: { userId_pathId: { userId, pathId } },
      create: { userId, pathId, status: "IN_PROGRESS" },
      update: {},
      select: { status: true, certificateId: true, certificate: { select: { revokedAt: true } } },
    });
  },

  /** Reads identity, status and publication date before editing a path in the console. */
  async findForConsoleEditCheck(id: string) {
    return prisma.path.findUnique({
      where: { id },
      select: { id: true, refCode: true, slug: true, status: true, publishedAt: true },
    });
  },

  /** Checks whether another path already holds the given refCode or slug. */
  async findConflicts(
    id: string,
    checks: { refCode?: string; slug?: string },
  ): Promise<{ refCodeConflict: boolean; slugConflict: boolean }> {
    const [refConflict, slugConflict] = await Promise.all([
      checks.refCode !== undefined
        ? prisma.path.findFirst({
            where: { refCode: checks.refCode, NOT: { id } },
            select: { id: true },
          })
        : Promise.resolve(null),
      checks.slug !== undefined
        ? prisma.path.findFirst({
            where: { slug: checks.slug, NOT: { id } },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    return { refCodeConflict: refConflict !== null, slugConflict: slugConflict !== null };
  },

  /** Updates a path, reconciles its ordered lessons, and writes the audit log atomically. */
  async updateWithLessonsAndAudit(input: {
    id: string;
    data: Prisma.PathUpdateInput;
    orderedLessonIds: readonly string[];
    actorId: string;
    auditMetadata: Prisma.InputJsonObject;
    timeoutMs?: number;
  }): Promise<void> {
    await prisma.$transaction(
      async (tx) => {
        await tx.path.update({ where: { id: input.id }, data: input.data });
        await this.replaceLessons(input.id, input.orderedLessonIds, tx);
        await tx.auditLog.create({
          data: {
            actorId: input.actorId,
            action: AUDIT_ACTION.path.update,
            targetType: "Path",
            targetId: input.id,
            metadata: input.auditMetadata,
          },
        });
      },
      input.timeoutMs !== undefined ? { timeout: input.timeoutMs } : undefined,
    );
  },

  /** Creates a new path with its initial ordered lessons from the console. */
  async createWithLessons(data: Prisma.PathCreateInput) {
    return prisma.path.create({ data });
  },

  /** Reads a path's current publication status. */
  async findStatusById(id: string): Promise<{ id: string; status: ContentStatus } | null> {
    return prisma.path.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
  },

  /** Updates a path's status and records the transition in the audit log atomically. */
  async updateStatusWithAudit(
    pathId: string,
    fromStatus: ContentStatus,
    status: ContentStatus,
    actorId: string,
  ): Promise<void> {
    const updateData: { status: ContentStatus; publishedAt?: Date } = { status };
    if (status === "PUBLISHED") updateData.publishedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.path.update({ where: { id: pathId }, data: updateData });
      await tx.auditLog.create({
        data: {
          actorId,
          action: AUDIT_ACTION.path.status,
          targetType: "Path",
          targetId: pathId,
          metadata: { from: fromStatus, to: status },
        },
      });
    });
  },

  /** Reads a path's title and status before console deletion. */
  async findForDelete(
    id: string,
  ): Promise<{ id: string; title: string; status: ContentStatus } | null> {
    return prisma.path.findUnique({
      where: { id },
      select: { id: true, title: true, status: true },
    });
  },

  /** Deletes a path by ID. */
  async deleteById(id: string): Promise<void> {
    await prisma.path.delete({ where: { id } });
  },
};
