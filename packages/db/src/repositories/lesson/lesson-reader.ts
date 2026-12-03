import { prisma } from "../../prisma.js";
import type { Category, ProgressStatus } from "@prisma/client";
import {
  catalogueWhere,
  lessonsVisibleTo,
  quizScoreOf,
  waivedLessonIdsFor,
  type CatalogueFilters,
  type LessonFilters,
} from "./lesson-types.js";

export const lessonReaderMethods = {
  /**
   * The lessons a learner may open whose title holds `q` (accents and case
   * folded), for the notes workspace's "rattacher à une leçon". The newest
   * first; every lesson they may open when `q` is empty.
   */
  async searchReadableTitles(
    viewerId: string,
    q: string,
    take: number,
  ): Promise<{ id: string; slug: string; title: string; category: Category }[]> {
    const term = q.trim();
    return prisma.lesson.findMany({
      where: {
        ...lessonsVisibleTo(viewerId),
        ...(term ? { title: { contains: term, mode: "insensitive" } } : {}),
      },
      orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
      take,
      select: { id: true, slug: true, title: true, category: true },
    });
  },

  /** The id of a published lesson this reader may open, by slug; null otherwise. */
  async findIdBySlug(slug: string, viewerId: string): Promise<string | null> {
    const lesson = await prisma.lesson.findFirst({
      where: { slug, ...lessonsVisibleTo(viewerId) },
      select: { id: true },
    });
    return lesson?.id ?? null;
  },

  /**
   * The title and the text of lessons, for a module's revision sheet. Published
   * ones only: the sheet is handed to learners, and a draft's or an archived
   * lesson's "à retenir" is not theirs to read.
   */
  async findRecapSources(ids: readonly string[]) {
    if (ids.length === 0) return [];
    return prisma.lesson.findMany({
      where: { id: { in: [...ids] }, status: "PUBLISHED" },
      select: { id: true, title: true, contentMdx: true },
    });
  },

  /**
   * A published lesson this reader may open, by slug.
   *
   * The reader is not decoration: a CLASS lesson is published, so "published"
   * alone would hand it to anyone who guessed the slug.
   */
  async findBySlug(slug: string, viewerId: string) {
    return prisma.lesson.findFirst({
      where: { slug, ...lessonsVisibleTo(viewerId) },
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        estimatedMinutes: true,
        xpReward: true,
        contentMdx: true,
        coverImageUrl: true,
        publishedAt: true,
      },
    });
  },

  /**
   * A published lesson this reader may open, by id, with what a completion or
   * a quiz answer reads off it. Null for a draft, an archived lesson, or a
   * class's own lesson the reader is not in the class of: none of them may be
   * completed or answered, whatever id the caller sends.
   */
  async findReadableById(lessonId: string, viewerId: string) {
    return prisma.lesson.findFirst({
      where: { id: lessonId, ...lessonsVisibleTo(viewerId) },
      select: {
        id: true,
        slug: true,
        title: true,
        xpReward: true,
        audience: true,
        category: true,
        contentMdx: true,
      },
    });
  },

  /**
   * A lesson by slug whatever its status or audience: a draft, an archived
   * one, a class's own. For an administrator reviewing the catalogue before
   * it is published; the caller checks the role, this only reads.
   */
  async findBySlugForReview(slug: string) {
    return prisma.lesson.findUnique({
      where: { slug },
      select: {
        id: true,
        refCode: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        estimatedMinutes: true,
        xpReward: true,
        contentMdx: true,
        coverImageUrl: true,
        publishedAt: true,
        status: true,
      },
    });
  },

  /** List published lessons with the user's progress joined. Used for the catalog page. */
  async findManyWithProgress(userId: string, filters: LessonFilters = {}) {
    const { page = 1, pageSize = 9 } = filters;
    const where = catalogueWhere(userId, filters);

    const [total, rows] = await Promise.all([
      prisma.lesson.count({ where }),
      prisma.lesson.findMany({
        where,
        ...(filters.paginate === false ? {} : { skip: (page - 1) * pageSize, take: pageSize }),
        orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
        select: {
          id: true,
          refCode: true,
          slug: true,
          title: true,
          description: true,
          category: true,
          difficulty: true,
          estimatedMinutes: true,
          xpReward: true,
          coverImageUrl: true,
          progress: {
            where: { userId },
            select: { status: true, completedAt: true, quizCorrect: true, quizTotal: true },
          },
        },
      }),
    ]);

    return {
      total,
      lessons: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description,
        category: row.category,
        difficulty: row.difficulty,
        estimatedMinutes: row.estimatedMinutes,
        xpReward: row.xpReward,
        coverImageUrl: row.coverImageUrl,
        refCode: row.refCode,
        progressStatus: row.progress[0]?.status ?? null,
        quizScore: quizScoreOf(row.progress[0]),
      })),
    };
  },

  /**
   * Lessons per category, for the filter badges.
   *
   * Counted for the reader, because the list is: a badge saying 40 over a list
   * of 41 is the kind of wrongness nobody reports and everybody notices. And
   * under the reader's other filters, for the same reason: each badge says
   * how many lessons a click on it would list. The category itself is left
   * out, or every badge but the chosen one would read 0.
   */
  async countByCategory(viewerId: string, filters: Omit<CatalogueFilters, "category"> = {}) {
    const rows = await prisma.lesson.groupBy({
      by: ["category"],
      // Dropped at run time too: the type keeps a literal out, not an object
      // that happens to carry one.
      where: catalogueWhere(viewerId, { ...filters, category: undefined }),
      _count: { id: true },
    });
    return Object.fromEntries(rows.map((r) => [r.category, r._count.id]));
  },

  async findProgress(userId: string, lessonId: string) {
    return prisma.userLessonProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
      select: { status: true, attempts: true, completedAt: true, timeSpentSeconds: true },
    });
  },

  /**
   * The lessons the placement test waived for the reader, among `lessonIds`
   * when given. A waiver opens a lesson and what follows it in its path, as a
   * completion would, without marking it completed or awarding anything.
   */
  findWaivedLessonIds: waivedLessonIdsFor,

  /**
   * The published paths these lessons belong to, each with its full ordered
   * lesson list, plus which of those lessons the reader has completed and
   * which the placement test waived.
   *
   * Whole paths rather than just the lessons asked about: the sequential rule
   * needs each lesson's neighbours, and a catalogue page asks about nine
   * lessons scattered across as many paths. Four queries whatever the page
   * size, instead of one per card.
   */
  async findPathContexts(userId: string, lessonIds: string[]) {
    if (lessonIds.length === 0) return { paths: [], completedLessonIds: [], waivedLessonIds: [] };

    const links = await prisma.pathLesson.findMany({
      where: { lessonId: { in: lessonIds }, path: { status: "PUBLISHED" } },
      select: { pathId: true },
    });
    if (links.length === 0) return { paths: [], completedLessonIds: [], waivedLessonIds: [] };

    const paths = await prisma.path.findMany({
      where: { id: { in: [...new Set(links.map((l) => l.pathId))] } },
      select: {
        id: true,
        slug: true,
        title: true,
        lessons: {
          // Order matters: the rule reads adjacency off this array.
          orderBy: { position: "asc" },
          where: { lesson: { status: "PUBLISHED" } },
          select: {
            position: true,
            lesson: {
              select: {
                id: true,
                slug: true,
                title: true,
                difficulty: true,
                category: true,
                xpReward: true,
                estimatedMinutes: true,
              },
            },
          },
        },
      },
    });

    const pathLessonIds = paths.flatMap((p) => p.lessons.map((pl) => pl.lesson.id));
    const [completed, waivedLessonIds] = await Promise.all([
      prisma.userLessonProgress.findMany({
        where: { userId, status: "COMPLETED", lessonId: { in: pathLessonIds } },
        select: { lessonId: true },
      }),
      waivedLessonIdsFor(userId, pathLessonIds),
    ]);

    return { paths, completedLessonIds: completed.map((c) => c.lessonId), waivedLessonIds };
  },

  /**
   * A lesson as the console's page of its ratings heads it: its title, and
   * the average and count kept on the row over every rating.
   */
  async findRatingTotals(lessonId: string) {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, title: true, avgRating: true, ratingsCount: true },
    });
  },

  /**
   * Who wrote a lesson, for the byline in the rail.
   *
   * The author is null once that account is erased: the lesson survives them,
   * the credit does not. It is never null for a lesson that simply has no
   * author, since every path that writes one sets it.
   */
  async findAuthor(lessonId: string) {
    return prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        publishedAt: true,
        createdAt: true,
        // The byline reads this: a lesson with no author is the platform's own
        // work on one side and an erased account on the other.
        audience: true,
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            role: true,
            preferences: { select: { publicProfile: true } },
          },
        },
      },
    });
  },

  async upsertProgress(data: {
    userId: string;
    lessonId: string;
    status: ProgressStatus;
    attempts?: number;
    completedAt?: Date;
  }) {
    return prisma.userLessonProgress.upsert({
      where: { userId_lessonId: { userId: data.userId, lessonId: data.lessonId } },
      create: {
        userId: data.userId,
        lessonId: data.lessonId,
        status: data.status,
        attempts: data.attempts ?? 1,
        ...(data.completedAt !== undefined ? { completedAt: data.completedAt } : {}),
      },
      update: {
        status: data.status,
        ...(data.completedAt !== undefined ? { completedAt: data.completedAt } : {}),
        ...(data.attempts !== undefined ? { attempts: data.attempts } : {}),
      },
    });
  },

  /** The lessons of any path this reader has completed, for each path's progress. */
  async findCompletedPathLessonIds(userId: string): Promise<string[]> {
    const rows = await prisma.userLessonProgress.groupBy({
      by: ["lessonId"],
      where: {
        userId,
        status: "COMPLETED",
        lesson: { pathLessons: { some: {} } },
      },
      _count: { lessonId: true },
    });
    return rows.map((row) => row.lessonId);
  },

  /** The MDX of some lessons, to read their quizzes off it. */
  async findContentByIds(ids: string[]) {
    return prisma.lesson.findMany({
      where: { id: { in: ids } },
      select: { id: true, contentMdx: true },
    });
  },

  /**
   * The published lessons of a path this reader has completed: the missions the
   * path draws. One finished before it was archived is not one of them.
   */
  async findCompletedInPath(userId: string, pathId: string): Promise<string[]> {
    const rows = await prisma.userLessonProgress.findMany({
      where: {
        userId,
        status: "COMPLETED",
        lesson: { status: "PUBLISHED", pathLessons: { some: { pathId } } },
      },
      select: { lessonId: true },
    });
    return rows.map((row) => row.lessonId);
  },

  /**
   * What a teacher may assign: the catalogue, plus the lessons written for the
   * classes they follow. Titles and categories only - the form needs to name a
   * lesson, not to render one.
   */
  async findAssignableFor(userId: string) {
    return prisma.lesson.findMany({
      where: lessonsVisibleTo(userId),
      orderBy: { title: "asc" },
      select: { id: true, title: true, category: true },
    });
  },

  /** Lessons a teacher can include in a class path, with class links to mark own material. */
  async findPickableForTeacher(userId: string) {
    return prisma.lesson.findMany({
      where: lessonsVisibleTo(userId),
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        category: true,
        audience: true,
        classLinks: { select: { classId: true } },
      },
    });
  },

  /** Minimal lesson metadata checked before assigning work to a class. */
  async findForAssignment(id: string) {
    return prisma.lesson.findUnique({
      where: { id },
      select: { id: true, title: true, slug: true, status: true },
    });
  },

  /** Counts how many of the given lesson IDs are visible to the specified user. */
  async countVisibleByIds(userId: string, lessonIds: string[]): Promise<number> {
    return prisma.lesson.count({
      where: { id: { in: lessonIds }, ...lessonsVisibleTo(userId) },
    });
  },
};
