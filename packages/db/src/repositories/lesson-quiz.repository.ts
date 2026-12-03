import { prisma } from "../prisma.js";

/** An answer as the page and the app need it. */
export interface RecordedQuizAnswer {
  quizId: string;
  selected: number;
  correct: boolean;
}

export const lessonQuizRepository = {
  /**
   * Keeps the first answer to a quiz, and returns the answer on record.
   *
   * A second submission - a double click, a second tab, a replayed request -
   * changes nothing: the unique index turns the insert into a no-op, and the
   * caller gets the earlier answer back to show. That is the whole rule of
   * "one attempt", and it holds because the database enforces it, not because
   * the page hid a button.
   */
  async recordFirst(
    userId: string,
    lessonId: string,
    answer: RecordedQuizAnswer,
  ): Promise<RecordedQuizAnswer> {
    await prisma.lessonQuizAnswer.createMany({
      data: [
        {
          userId,
          lessonId,
          quizId: answer.quizId,
          selected: answer.selected,
          correct: answer.correct,
        },
      ],
      skipDuplicates: true,
    });
    return prisma.lessonQuizAnswer.findUniqueOrThrow({
      where: { userId_lessonId_quizId: { userId, lessonId, quizId: answer.quizId } },
      select: { quizId: true, selected: true, correct: true },
    });
  },

  /**
   * What the console's funnel of a lesson is read from (/lessons/[id]/progress,
   * `lessonDropoff` of @cyberlearn/lib): the lesson's text, for its quizzes in
   * order, every learner's progress on it and every answer to its quizzes.
   * The team's own accounts are left out: their tests are not learners.
   * Null when there is no such lesson.
   */
  async dropoffRows(lessonId: string) {
    const learner = { role: { not: "ADMIN" as const } };
    const [lesson, progress, answers] = await Promise.all([
      prisma.lesson.findUnique({
        where: { id: lessonId },
        select: { id: true, title: true, contentMdx: true },
      }),
      prisma.userLessonProgress.findMany({
        where: { lessonId, user: learner },
        select: { userId: true, status: true, lastAccessedAt: true },
      }),
      prisma.lessonQuizAnswer.findMany({
        where: { lessonId, user: learner },
        select: { userId: true, quizId: true, correct: true, answeredAt: true },
      }),
    ]);
    if (lesson === null) return null;
    return { lesson, progress, answers };
  },

  /** How many learners opened the lesson and finished it, for the card on its console page. */
  async startedAndCompleted(lessonId: string): Promise<{ started: number; completed: number }> {
    const learner = { role: { not: "ADMIN" as const } };
    const [started, completed] = await Promise.all([
      prisma.userLessonProgress.count({
        where: { lessonId, user: learner, status: { not: "NOT_STARTED" } },
      }),
      prisma.userLessonProgress.count({ where: { lessonId, user: learner, status: "COMPLETED" } }),
    ]);
    return { started, completed };
  },

  /**
   * Batch dropoff inputs scoped to a specific set of lessons and learners (used
   * by /my-class so a teacher only ever reads progress for their own class roster).
   */
  async dropoffRowsForUsers(lessonIds: readonly string[], userIds: readonly string[]) {
    if (lessonIds.length === 0 || userIds.length === 0) {
      return { lessons: [], progress: [], answers: [] };
    }
    const lessonsFilter = [...lessonIds];
    const usersFilter = [...userIds];
    const [lessons, progress, answers] = await Promise.all([
      prisma.lesson.findMany({
        where: { id: { in: lessonsFilter } },
        select: { id: true, contentMdx: true },
      }),
      prisma.userLessonProgress.findMany({
        where: { lessonId: { in: lessonsFilter }, userId: { in: usersFilter } },
        select: { lessonId: true, userId: true, status: true, lastAccessedAt: true },
      }),
      prisma.lessonQuizAnswer.findMany({
        where: { lessonId: { in: lessonsFilter }, userId: { in: usersFilter } },
        select: { lessonId: true, userId: true, quizId: true, correct: true, answeredAt: true },
      }),
    ]);
    return { lessons, progress, answers };
  },

  /**
   * Aggregated health metrics across published catalogue lessons (excluding
   * ADMIN accounts), powering the console's rework-priority table.
   */
  async catalogHealthRows(now: Date = new Date()) {
    const learner = { role: { not: "ADMIN" as const } };
    const stallBefore = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const [lessons, startedRows, completedRows, stalledRows, answerRows, reportRows] =
      await Promise.all([
        prisma.lesson.findMany({
          where: { status: "PUBLISHED", audience: "CATALOGUE" },
          select: {
            id: true,
            title: true,
            slug: true,
            category: true,
            avgRating: true,
            ratingsCount: true,
          },
        }),
        prisma.userLessonProgress.groupBy({
          by: ["lessonId"],
          where: { user: learner, status: { not: "NOT_STARTED" } },
          _count: { _all: true },
        }),
        prisma.userLessonProgress.groupBy({
          by: ["lessonId"],
          where: { user: learner, status: "COMPLETED" },
          _count: { _all: true },
        }),
        prisma.userLessonProgress.groupBy({
          by: ["lessonId"],
          where: {
            user: learner,
            status: "IN_PROGRESS",
            lastAccessedAt: { lte: stallBefore },
          },
          _count: { _all: true },
        }),
        prisma.lessonQuizAnswer.groupBy({
          by: ["lessonId", "correct"],
          where: { user: learner },
          _count: { _all: true },
        }),
        prisma.quizReport.groupBy({
          by: ["lessonId"],
          where: { status: "OPEN" },
          _count: { _all: true },
        }),
      ]);

    const startedMap = new Map(startedRows.map((r) => [r.lessonId, r._count._all]));
    const completedMap = new Map(completedRows.map((r) => [r.lessonId, r._count._all]));
    const stalledMap = new Map(stalledRows.map((r) => [r.lessonId, r._count._all]));
    const reportMap = new Map(reportRows.map((r) => [r.lessonId, r._count._all]));
    const quizMap = new Map<string, { total: number; correct: number }>();
    for (const r of answerRows) {
      const entry = quizMap.get(r.lessonId) ?? { total: 0, correct: 0 };
      entry.total += r._count._all;
      if (r.correct) entry.correct += r._count._all;
      quizMap.set(r.lessonId, entry);
    }

    return lessons.map((lesson) => {
      const quiz = quizMap.get(lesson.id) ?? { total: 0, correct: 0 };
      return {
        id: lesson.id,
        title: lesson.title,
        slug: lesson.slug,
        category: lesson.category,
        averageRating: lesson.avgRating,
        ratingCount: lesson.ratingsCount,
        started: startedMap.get(lesson.id) ?? 0,
        completed: completedMap.get(lesson.id) ?? 0,
        stalled: stalledMap.get(lesson.id) ?? 0,
        quizAnswers: quiz.total,
        quizCorrect: quiz.correct,
        openReports: reportMap.get(lesson.id) ?? 0,
      };
    });
  },

  async findForLesson(userId: string, lessonId: string): Promise<RecordedQuizAnswer[]> {
    return prisma.lessonQuizAnswer.findMany({
      where: { userId, lessonId },
      select: { quizId: true, selected: true, correct: true },
      orderBy: { answeredAt: "asc" },
    });
  },

  /** Every answer the account gave, in every lesson, oldest first, for its GDPR export (rgpd/build-export.ts). */
  async exportFor(userId: string) {
    return prisma.lessonQuizAnswer.findMany({
      where: { userId },
      select: {
        quizId: true,
        selected: true,
        correct: true,
        answeredAt: true,
        lesson: { select: { title: true } },
      },
      orderBy: { answeredAt: "asc" },
    });
  },
};
