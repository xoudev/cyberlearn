import { prisma } from "../../prisma.js";
import type { Category, ContentStatus, Difficulty, Prisma, ProgressStatus } from "@prisma/client";
import { isFirstCatalogueLesson } from "@cyberlearn/types";
import type { ConsolePage, SortDir } from "../console-page.js";
import { LESSON_CONTENT_SELECT, type LessonContent } from "../lesson-version.repository.js";

/**
 * What the open catalogue is, in one place.
 *
 * Published was the whole rule while every lesson belonged to everyone. It
 * stopped being so the moment a teacher could write one for their own classes:
 * a CLASS lesson is published - a class has to be able to open it - and it is
 * not catalogue content. Anything that counts, ranks or recommends lessons to
 * the platform at large reads this, so a private lesson cannot turn up in a
 * path, in the placement recommendations, or in the figures on the dashboard.
 */
export const CATALOGUE_LESSON = {
  status: "PUBLISHED",
  audience: "CATALOGUE",
} as const satisfies Prisma.LessonWhereInput;

/**
 * What one person may open: the catalogue, plus the lessons written for the
 * classes they are in or teach.
 *
 * Scoped by the caller's own id rather than by a role, like every other class
 * read: Prisma connects as the table owner and bypasses RLS, so the policy on
 * public.lessons is a second line of defence over the Data API and this where
 * clause is the one doing the work.
 */
export function lessonsVisibleTo(userId: string): Prisma.LessonWhereInput {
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

/** What the catalogue can be narrowed by: the facets beside the list, and its search box. */
export interface CatalogueFilters {
  category?: Category | undefined;
  difficulty?: Difficulty | undefined;
  /** Filter by user's progress status. Requires userId to be meaningful. */
  progressStatus?: ProgressStatus | undefined;
  search?: string | undefined;
}

export interface LessonFilters extends CatalogueFilters {
  page?: number;
  pageSize?: number;
  /** Fetch the matching catalogue before applying user-specific availability ordering. */
  paginate?: boolean;
}

/**
 * The catalogue one reader sees, narrowed by the filters they chose.
 *
 * Each condition is its own term of an AND, never spread into one object: the
 * visibility rule and the search both say OR, and spread together the search's
 * OR replaced the audience one, so a search listed every class's own lessons.
 * The list and the counts beside it both read this, so they cannot disagree.
 */
export function catalogueWhere(
  userId: string,
  filters: CatalogueFilters = {},
): Prisma.LessonWhereInput {
  const { category, difficulty, progressStatus, search } = filters;
  const terms: Prisma.LessonWhereInput[] = [
    // Their class's own lessons sit in the catalogue beside the platform's,
    // for them alone. A separate list would mean a second place to look, a
    // second search box, and a lesson that is real work being filed as an
    // annexe.
    lessonsVisibleTo(userId),
  ];
  if (category !== undefined) terms.push({ category });
  if (difficulty !== undefined) terms.push({ difficulty });
  if (progressStatus === "COMPLETED" || progressStatus === "IN_PROGRESS") {
    terms.push({ progress: { some: { userId, status: progressStatus } } });
  } else if (progressStatus === "NOT_STARTED") {
    terms.push({ progress: { none: { userId } } });
  }
  if (search !== undefined && search.length > 0) {
    terms.push({
      OR: [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ],
    });
  }
  return { AND: terms };
}

/**
 * A completed lesson's quiz score, as the catalogue shows it ("3/5"). Null
 * before completion, for a lesson without quizzes, and for one completed
 * before answers were recorded.
 */
export function quizScoreOf(
  progress: { status: string; quizCorrect: number | null; quizTotal: number | null } | undefined,
): { correct: number; total: number } | null {
  if (progress?.status !== "COMPLETED") return null;
  if (progress.quizTotal === null || progress.quizTotal === 0 || progress.quizCorrect === null) {
    return null;
  }
  return { correct: progress.quizCorrect, total: progress.quizTotal };
}

/** The console's two lesson lists: the working one, and the archives. */
export type ConsoleLessonFolder = "active" | "archives";

/** Which catalogue a lesson comes from: a teacher's class, the first one (CL-LSN-NNN), the new one. */
export type ConsoleLessonOrigin = "new" | "first" | "class";

export type ConsoleLessonSort = "title" | "category" | "difficulty" | "xp" | "rating" | "status";

export interface ConsoleLessonQuery extends ConsolePage {
  folder: ConsoleLessonFolder;
  /** Part of a title, a refCode or a slug; empty for none. */
  q: string;
  category: Category | undefined;
  difficulty: Difficulty | undefined;
  /** The working list only: the archives hold one status. */
  status: "DRAFT" | "PUBLISHED" | undefined;
  origin: ConsoleLessonOrigin | undefined;
  /** None keeps the list's own order: drafts first, newest first. */
  sort: { key: ConsoleLessonSort; dir: SortDir } | undefined;
}

export const CONSOLE_LESSON_ROW = {
  id: true,
  refCode: true,
  slug: true,
  title: true,
  category: true,
  difficulty: true,
  status: true,
  audience: true,
  xpReward: true,
  estimatedMinutes: true,
  avgRating: true,
  ratingsCount: true,
  _count: {
    select: {
      progress: { where: { status: "COMPLETED" } },
      pathLessons: true,
    },
  },
} as const satisfies Prisma.LessonSelect;

export type ConsoleLessonRow = Prisma.LessonGetPayload<{ select: typeof CONSOLE_LESSON_ROW }>;

/** What the console's quick search shows of a lesson. */
export const CONSOLE_LESSON_HIT = {
  id: true,
  refCode: true,
  title: true,
  status: true,
  audience: true,
} as const satisfies Prisma.LessonSelect;

export type ConsoleLessonHit = Prisma.LessonGetPayload<{ select: typeof CONSOLE_LESSON_HIT }>;

/**
 * A lesson with the catalogue paths that hold it, for its page in the
 * console. A teacher's class path is not the console's to edit from there,
 * so it is not read.
 */
export const LESSON_CATALOGUE_PATHS = {
  id: true,
  refCode: true,
  audience: true,
  pathLessons: {
    where: { path: { audience: "CATALOGUE" } },
    select: { pathId: true, path: { select: { refCode: true } } },
  },
} as const satisfies Prisma.LessonSelect;

export type LessonCataloguePaths = Prisma.LessonGetPayload<{
  select: typeof LESSON_CATALOGUE_PATHS;
}>;

/** A lesson with the refCodes of the lessons it requires, for its page in the console. */
export const LESSON_PREREQUISITES = {
  id: true,
  refCode: true,
  audience: true,
  prerequisites: { select: { prerequisite: { select: { refCode: true } } } },
} as const satisfies Prisma.LessonSelect;

export type LessonPrerequisites = Prisma.LessonGetPayload<{
  select: typeof LESSON_PREREQUISITES;
}>;

/**
 * A lesson as its studio opens on it: the content it publishes, its state
 * and rating, the paths that hold it with the place in each, and what it
 * requires.
 */
export const LESSON_STUDIO = {
  ...LESSON_CONTENT_SELECT,
  id: true,
  status: true,
  audience: true,
  version: true,
  avgRating: true,
  ratingsCount: true,
  pathLessons: {
    select: {
      position: true,
      module: { select: { title: true } },
      path: {
        select: { id: true, refCode: true, title: true, status: true, audience: true },
      },
    },
  },
  prerequisites: { select: { prerequisiteId: true } },
} as const satisfies Prisma.LessonSelect;

export type LessonStudioView = Prisma.LessonGetPayload<{ select: typeof LESSON_STUDIO }>;

/** A lesson the console offers as a prerequisite. */
export interface LessonOption {
  id: string;
  refCode: string;
  title: string;
}

/** A lesson and its refCode, as the console's audit rows name it. */
export interface LessonRef {
  id: string;
  refCode: string;
}

/** What the console checks before it deletes a lesson. */
export interface LessonDeletionCheck {
  id: string;
  title: string;
  status: ContentStatus;
  /** How many paths, catalogue or class, hold it. */
  pathCount: number;
}

/** A lesson the console's form creates. */
export interface ConsoleLessonCreate {
  /** Everything the lesson holds, the slug and the cover included. */
  fields: LessonContent;
  /** PUBLISHED, stamped now, rather than DRAFT. */
  publish: boolean;
  /** The administrator creating it: its author, and the actor of its audit row. */
  actorId: string;
  /** The catalogue paths it joins, in the order chosen: each takes it at its end. */
  paths: readonly LessonRef[];
  /** The lessons it requires, every one already checked to be a catalogue lesson. */
  prerequisiteIds: readonly string[];
}

/** A lesson moved in and out of catalogue paths from its page in the console. */
export interface ConsoleLessonPathsChange {
  lesson: LessonRef;
  /** The paths it joins, in the order chosen: each takes it at its end. */
  added: readonly LessonRef[];
  /** The paths it leaves: each closes the gap. */
  removed: readonly LessonRef[];
  actorId: string;
}

/** A lesson's prerequisites replaced from its page in the console. */
export interface ConsoleLessonPrerequisitesChange {
  lesson: LessonRef;
  /** The refCodes it requires today, for the audit row. */
  before: readonly string[];
  /** What it requires from now on, in the order chosen. */
  prerequisites: readonly LessonRef[];
  actorId: string;
  /**
   * The loop these prerequisites would close, as a chain of lesson ids, or
   * null. Given the catalogue's links as the transaction reads them, before
   * anything is written.
   */
  findCycle: (edges: { lessonId: string; prerequisiteId: string }[]) => string[] | null;
}

/** A console search over a lesson's title, refCode or slug. */
export function consoleLessonTextWhere(q: string): Prisma.LessonWhereInput {
  return {
    OR: [
      { title: { contains: q, mode: "insensitive" } },
      { refCode: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
    ],
  };
}

function folderWhere(folder: ConsoleLessonFolder): Prisma.LessonWhereInput {
  return folder === "archives"
    ? { status: "ARCHIVED" }
    : { status: { in: ["DRAFT", "PUBLISHED"] } };
}

/**
 * The first catalogue is told apart by the shape of its refCode, which a
 * Prisma filter cannot express. Its lessons are read once, ids and codes only,
 * and only when the origin filter asks for them.
 */
async function firstCatalogueIds(folder: ConsoleLessonFolder): Promise<string[]> {
  const catalogue = await prisma.lesson.findMany({
    where: { AND: [folderWhere(folder), { audience: "CATALOGUE" }] },
    select: { id: true, refCode: true },
  });
  return catalogue.filter((row) => isFirstCatalogueLesson(row.refCode)).map((row) => row.id);
}

/**
 * The lessons a console filter matches. Each filter is its own term of an AND,
 * as in catalogueWhere: the search says OR, and spread into one object with
 * another OR one of them would be lost.
 */
export async function consoleLessonWhere(
  query: ConsoleLessonQuery,
): Promise<Prisma.LessonWhereInput> {
  const terms: Prisma.LessonWhereInput[] = [folderWhere(query.folder)];
  if (query.folder === "active" && query.status !== undefined) terms.push({ status: query.status });
  if (query.category !== undefined) terms.push({ category: query.category });
  if (query.difficulty !== undefined) terms.push({ difficulty: query.difficulty });
  const q = query.q.trim();
  if (q !== "") terms.push(consoleLessonTextWhere(q));
  if (query.origin === "class") {
    terms.push({ audience: "CLASS" });
  } else if (query.origin !== undefined) {
    const first = await firstCatalogueIds(query.folder);
    terms.push(
      query.origin === "first"
        ? { id: { in: first } }
        : { audience: "CATALOGUE", id: { notIn: first } },
    );
  }
  return { AND: terms };
}

export function consoleLessonOrder(
  sort: ConsoleLessonQuery["sort"],
): Prisma.LessonOrderByWithRelationInput[] {
  // The id last: rows that tie would otherwise trade places between pages.
  const tieBreak: Prisma.LessonOrderByWithRelationInput = { id: "asc" };
  if (sort === undefined) return [{ status: "asc" }, { createdAt: "desc" }, tieBreak];
  switch (sort.key) {
    case "title":
      return [{ title: sort.dir }, tieBreak];
    case "category":
      return [{ category: sort.dir }, { title: "asc" }, tieBreak];
    case "difficulty":
      return [{ difficulty: sort.dir }, { title: "asc" }, tieBreak];
    case "xp":
      return [{ xpReward: sort.dir }, { title: "asc" }, tieBreak];
    case "rating":
      // A lesson nobody rated has no average: it goes last whichever way the
      // column sorts, rather than reading as the worst or the best. Between
      // two equal averages, the one more people gave comes first.
      return [
        { avgRating: { sort: sort.dir, nulls: "last" } },
        { ratingsCount: "desc" },
        { title: "asc" },
        tieBreak,
      ];
    case "status":
      return [{ status: sort.dir }, { createdAt: "desc" }, tieBreak];
  }
}

/** See lessonRepository.findWaivedLessonIds. */
export async function waivedLessonIdsFor(userId: string, lessonIds?: string[]): Promise<string[]> {
  if (lessonIds?.length === 0) return [];
  const rows = await prisma.userSkipWaiver.findMany({
    where: { userId, ...(lessonIds !== undefined ? { lessonId: { in: lessonIds } } : {}) },
    select: { lessonId: true },
  });
  return rows.map((row) => row.lessonId);
}
