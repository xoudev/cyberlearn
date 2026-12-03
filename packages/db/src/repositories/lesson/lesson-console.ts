import { prisma } from "../../prisma.js";
import type { ContentAudience, ContentStatus, Prisma } from "@prisma/client";
import { AUDIT_ACTION } from "../../audit-actions.js";
import { auditLogRepository } from "../audit-log.repository.js";
import { readSlice, type ConsoleSlice } from "../console-page.js";
import { pathRepository } from "../path.repository.js";
import {
  CATALOGUE_LESSON,
  CONSOLE_LESSON_HIT,
  CONSOLE_LESSON_ROW,
  LESSON_CATALOGUE_PATHS,
  LESSON_PREREQUISITES,
  LESSON_STUDIO,
  consoleLessonOrder,
  consoleLessonTextWhere,
  consoleLessonWhere,
  type ConsoleLessonCreate,
  type ConsoleLessonHit,
  type ConsoleLessonPathsChange,
  type ConsoleLessonPrerequisitesChange,
  type ConsoleLessonQuery,
  type ConsoleLessonRow,
  type LessonCataloguePaths,
  type LessonDeletionCheck,
  type LessonOption,
  type LessonPrerequisites,
  type LessonStudioView,
} from "./lesson-types.js";

export const lessonConsoleMethods = {
  /**
   * One page of one of the console's lesson lists, under its filters. The
   * completions are counted in the same read; no column sorts by them, since
   * the database can only order by every progress row, finished or not.
   */
  async listForConsole(query: ConsoleLessonQuery): Promise<ConsoleSlice<ConsoleLessonRow>> {
    const where = await consoleLessonWhere(query);
    return readSlice(
      query,
      () => prisma.lesson.count({ where }),
      ({ skip, take }) =>
        prisma.lesson.findMany({
          where,
          orderBy: consoleLessonOrder(query.sort),
          skip,
          take,
          select: CONSOLE_LESSON_ROW,
        }),
    );
  },

  /**
   * The few lessons the console's quick search offers for a term, whatever
   * their status: a lesson somebody is looking for by name is as likely to be
   * a draft or in the archives as on the site, and the result says which.
   * Drafts first, the archives last, then by title. An empty term matches
   * nothing.
   */
  async searchForConsole(q: string, take: number): Promise<ConsoleLessonHit[]> {
    const term = q.trim();
    if (term === "") return [];
    return prisma.lesson.findMany({
      where: consoleLessonTextWhere(term),
      orderBy: [{ status: "asc" }, { title: "asc" }, { id: "asc" }],
      take,
      select: CONSOLE_LESSON_HIT,
    });
  },

  /** How many lessons each status holds, every audience included. */
  async countByStatus(): Promise<Record<ContentStatus, number>> {
    const grouped = await prisma.lesson.groupBy({ by: ["status"], _count: { _all: true } });
    const count = (status: ContentStatus): number =>
      grouped.find((g) => g.status === status)?._count._all ?? 0;
    return { DRAFT: count("DRAFT"), PUBLISHED: count("PUBLISHED"), ARCHIVED: count("ARCHIVED") };
  },

  /**
   * Every prerequisite link of the catalogue, for the console's cycle check
   * before a lesson's prerequisites change. A few rows per lesson: the whole
   * graph is read once rather than walked query by query.
   */
  async findPrerequisiteEdges(
    db: Prisma.TransactionClient = prisma,
  ): Promise<{ lessonId: string; prerequisiteId: string }[]> {
    return db.lessonPrerequisite.findMany({ select: { lessonId: true, prerequisiteId: true } });
  },

  /**
   * Gives a lesson exactly these prerequisites. Runs in the caller's
   * transaction, which also checked them and writes the audit line.
   */
  async replacePrerequisites(
    lessonId: string,
    prerequisiteIds: readonly string[],
    db: Prisma.TransactionClient = prisma,
  ): Promise<void> {
    await db.lessonPrerequisite.deleteMany({ where: { lessonId } });
    if (prerequisiteIds.length === 0) return;
    await db.lessonPrerequisite.createMany({
      data: prerequisiteIds.map((prerequisiteId) => ({ lessonId, prerequisiteId })),
      skipDuplicates: true,
    });
  },

  // ── Console ─────────────────────────────────────────────────────────────────
  //
  // What the console's lesson pages read and write. Every write lands with its
  // audit row, in the same transaction when the console wrote one before.

  /**
   * Every refCode of the CL-LSN- series, whatever the lesson's audience or
   * status: the code the console proposes has to be free of all of them.
   */
  async findLessonRefCodes(): Promise<string[]> {
    const rows = await prisma.lesson.findMany({
      where: { refCode: { startsWith: "CL-LSN-" } },
      select: { refCode: true },
    });
    return rows.map((row) => row.refCode);
  },

  /** The catalogue lessons among these ids: the only ones a catalogue lesson may require. */
  async findCatalogueIds(ids: readonly string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await prisma.lesson.findMany({
      where: { id: { in: [...ids] }, audience: "CATALOGUE" },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },

  /** The lessons among these ids, with their audience, chosen as prerequisites. */
  async findPrerequisiteChoices(
    ids: readonly string[],
  ): Promise<{ id: string; refCode: string; audience: ContentAudience }[]> {
    if (ids.length === 0) return [];
    return prisma.lesson.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, refCode: true, audience: true },
    });
  },

  /** Which of this refCode and this slug a lesson other than `lessonId` already holds. */
  async findTaken(
    fields: { refCode: string; slug: string },
    lessonId: string,
  ): Promise<{ refCode: boolean; slug: boolean }> {
    const [refCodeOwner, slugOwner] = await Promise.all([
      prisma.lesson.findFirst({
        where: { refCode: fields.refCode, NOT: { id: lessonId } },
        select: { id: true },
      }),
      prisma.lesson.findFirst({
        where: { slug: fields.slug, NOT: { id: lessonId } },
        select: { id: true },
      }),
    ]);
    return { refCode: refCodeOwner !== null, slug: slugOwner !== null };
  },

  /** The lesson as its studio opens on it; null when it does not exist. */
  async findForStudio(lessonId: string): Promise<LessonStudioView | null> {
    return prisma.lesson.findUnique({ where: { id: lessonId }, select: LESSON_STUDIO });
  },

  /**
   * The lessons the console offers a lesson to require, by refCode: the
   * catalogue's, archives left aside, without the lesson itself (`except`),
   * and those already required kept even if archived since (`keep`).
   */
  async findPrerequisiteOptions(
    options: { except?: string; keep?: readonly string[] } = {},
  ): Promise<LessonOption[]> {
    return prisma.lesson.findMany({
      where: {
        ...(options.except !== undefined && { NOT: { id: options.except } }),
        OR: [
          { audience: "CATALOGUE", status: { not: "ARCHIVED" } },
          { id: { in: [...(options.keep ?? [])] } },
        ],
      },
      orderBy: { refCode: "asc" },
      select: { id: true, refCode: true, title: true },
    });
  },

  async findCataloguePaths(lessonId: string): Promise<LessonCataloguePaths | null> {
    return prisma.lesson.findUnique({ where: { id: lessonId }, select: LESSON_CATALOGUE_PATHS });
  },

  async findPrerequisites(lessonId: string): Promise<LessonPrerequisites | null> {
    return prisma.lesson.findUnique({ where: { id: lessonId }, select: LESSON_PREREQUISITES });
  },

  async findStatus(lessonId: string): Promise<{ id: string; status: ContentStatus } | null> {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, status: true },
    });
  },

  async findForDeletion(lessonId: string): Promise<LessonDeletionCheck | null> {
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, title: true, status: true, _count: { select: { pathLessons: true } } },
    });
    if (!lesson) return null;
    return {
      id: lesson.id,
      title: lesson.title,
      status: lesson.status,
      pathCount: lesson._count.pathLessons,
    };
  },

  /**
   * Creates a lesson from the console's form, with its paths, its
   * prerequisites and its `lesson.create` row, in one transaction. A refCode
   * or a slug already taken throws the unique violation, and nothing is
   * written.
   */
  async createFromConsole(create: ConsoleLessonCreate): Promise<string> {
    return prisma.$transaction(async (tx) => {
      const lesson = await tx.lesson.create({
        data: {
          ...create.fields,
          authorId: create.actorId,
          status: create.publish ? "PUBLISHED" : "DRAFT",
          publishedAt: create.publish ? new Date() : null,
        },
      });

      // In the order chosen: each path takes the lesson at its end.
      for (const path of create.paths) await pathRepository.attachLesson(path.id, lesson.id, tx);
      await this.replacePrerequisites(lesson.id, create.prerequisiteIds, tx);

      await auditLogRepository.record(
        {
          actorId: create.actorId,
          action: AUDIT_ACTION.lesson.create,
          targetType: "Lesson",
          targetId: lesson.id,
          metadata: {
            title: lesson.title,
            status: lesson.status,
            paths: create.paths.map((path) => path.refCode),
            prerequisites: create.prerequisiteIds.length,
          },
        },
        tx,
      );
      return lesson.id;
    });
  },

  /**
   * Sets one lesson's status, publishedAt stamped on a publish, with its
   * `lesson.status` row in the same transaction.
   */
  async changeStatus(change: {
    lessonId: string;
    from: ContentStatus;
    to: ContentStatus;
    actorId: string;
  }): Promise<void> {
    const data: { status: ContentStatus; publishedAt?: Date } = { status: change.to };
    if (change.to === "PUBLISHED") data.publishedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.lesson.update({ where: { id: change.lessonId }, data });
      await auditLogRepository.record(
        {
          actorId: change.actorId,
          action: AUDIT_ACTION.lesson.status,
          targetType: "Lesson",
          targetId: change.lessonId,
          metadata: { from: change.from, to: change.to },
        },
        tx,
      );
    });
  },

  /**
   * One status for many lessons, from the list's selection, with one
   * `lesson.status.bulk` row naming the first of them and how many were
   * asked. Returns how many rows changed.
   */
  async changeStatuses(change: {
    lessonIds: readonly string[];
    to: ContentStatus;
    actorId: string;
  }): Promise<number> {
    const data: { status: ContentStatus; publishedAt?: Date } = { status: change.to };
    if (change.to === "PUBLISHED") data.publishedAt = new Date();
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.lesson.updateMany({
        where: { id: { in: [...change.lessonIds] } },
        data,
      });
      await auditLogRepository.record(
        {
          actorId: change.actorId,
          action: AUDIT_ACTION.lesson.statusBulk,
          targetType: "Lesson",
          targetId: change.lessonIds[0] ?? null,
          metadata: { to: change.to, count: change.lessonIds.length },
        },
        tx,
      );
      return count;
    });
  },

  /**
   * Deletes a lesson. What hangs off it goes with it; the console refuses a
   * published lesson, or one a path holds, before it gets here.
   */
  async delete(lessonId: string): Promise<void> {
    await prisma.lesson.delete({ where: { id: lessonId } });
  },

  /**
   * Moves a lesson in and out of catalogue paths, with its `lesson.paths`
   * row, in one transaction: the paths it leaves close the gap, those it
   * joins take it at their end (pathRepository.detachLesson, attachLesson).
   */
  async changePaths(change: ConsoleLessonPathsChange): Promise<void> {
    await prisma.$transaction(async (tx) => {
      for (const path of change.removed) {
        await pathRepository.detachLesson(path.id, change.lesson.id, tx);
      }
      for (const path of change.added) {
        await pathRepository.attachLesson(path.id, change.lesson.id, tx);
      }
      await auditLogRepository.record(
        {
          actorId: change.actorId,
          action: AUDIT_ACTION.lesson.paths,
          targetType: "Lesson",
          targetId: change.lesson.id,
          metadata: {
            refCode: change.lesson.refCode,
            added: change.added.map((path) => path.refCode),
            removed: change.removed.map((path) => path.refCode),
          },
        },
        tx,
      );
    });
  },

  /**
   * Gives a lesson exactly these prerequisites, with its
   * `lesson.prerequisites` row (refCodes before and after, sorted), unless
   * they would close a loop: the check reads the links inside the transaction
   * that replaces them, and a loop is returned with nothing written. Null once
   * they are saved.
   */
  async changePrerequisites(change: ConsoleLessonPrerequisitesChange): Promise<string[] | null> {
    const ids = change.prerequisites.map((lesson) => lesson.id);
    return prisma.$transaction(async (tx) => {
      const cycle = change.findCycle(await this.findPrerequisiteEdges(tx));
      if (cycle) return cycle;
      await this.replacePrerequisites(change.lesson.id, ids, tx);
      await auditLogRepository.record(
        {
          actorId: change.actorId,
          action: AUDIT_ACTION.lesson.prerequisites,
          targetType: "Lesson",
          targetId: change.lesson.id,
          metadata: {
            refCode: change.lesson.refCode,
            before: [...change.before].sort(),
            after: change.prerequisites.map((lesson) => lesson.refCode).sort(),
          },
        },
        tx,
      );
      return null;
    });
  },

  /**
   * The lessons a badge's criterion may name. CATALOGUE_LESSON, not just
   * published: a lesson a teacher wrote for one class is published, and
   * putting it behind a badge or inside a path would promise it to people who
   * cannot open it.
   */
  async findCatalogueOptions() {
    return prisma.lesson.findMany({
      where: CATALOGUE_LESSON,
      select: { id: true, title: true, slug: true, category: true },
      orderBy: [{ category: "asc" }, { title: "asc" }],
    });
  },

  /**
   * The lessons a new path may be staged with. Drafts are offered on purpose -
   * a path is staged before either is published - but a class's own lesson
   * never belongs in one.
   */
  async findStageableForPath() {
    return prisma.lesson.findMany({
      where: { audience: "CATALOGUE" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        refCode: true,
        title: true,
        category: true,
        difficulty: true,
        estimatedMinutes: true,
        xpReward: true,
      },
    });
  },

  /** The published catalogue lessons an existing path may take (findCatalogueOptions says why these). */
  async findPublishedForPath() {
    return prisma.lesson.findMany({
      where: CATALOGUE_LESSON,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        refCode: true,
        title: true,
        category: true,
        difficulty: true,
        estimatedMinutes: true,
        xpReward: true,
      },
    });
  },
};
