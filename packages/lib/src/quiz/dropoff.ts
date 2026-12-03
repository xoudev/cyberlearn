/**
 * Where learners stop in a lesson, as the console's lesson page reads it
 * (/lessons/[id]/progress).
 *
 * Nothing records how far into a lesson a reader scrolled. What is recorded
 * is every quiz answered (lesson_quiz_answers, one answer per quiz), and the
 * site lets nobody past a section before its quiz is answered: the last quiz a
 * learner answered on a lesson they have not finished is where they stand.
 * Somebody who has not been back for `STALL_DAYS` has stopped there.
 */

/** Days without opening the lesson after which an unfinished lesson counts as dropped. */
export const STALL_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DropoffQuiz {
  id: string;
  question: string;
}

export interface DropoffProgress {
  userId: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  lastAccessedAt: Date;
}

export interface DropoffAnswer {
  userId: string;
  quizId: string;
  correct: boolean;
  answeredAt: Date;
}

export interface QuizStep {
  id: string;
  /** 1-based, in the lesson's order. */
  position: number;
  question: string;
  /** Learners who answered it. */
  answered: number;
  /** Of those, the right answers. */
  correct: number;
  /** Learners who stopped right after it: their last answer, lesson unfinished, gone for a week. */
  stoppedAfter: number;
}

export interface LessonDropoff {
  /** Learners who opened the lesson at least once. */
  started: number;
  completed: number;
  /** Unfinished and not opened for `STALL_DAYS`: they stopped. */
  stalled: number;
  /** Unfinished, opened within `STALL_DAYS`: still at it. */
  ongoing: number;
  /** Stopped before answering the first quiz. */
  stoppedBeforeFirst: number;
  steps: QuizStep[];
  /** Answers to the lesson's quizzes, all learners, and the right ones. */
  answers: number;
  correctAnswers: number;
}

/**
 * The lesson's funnel: how many started and finished, and quiz by quiz, how
 * many answered, how many got it right, how many stopped right after it.
 * Answers to a quiz the lesson no longer has are left out.
 */
export function lessonDropoff(input: {
  quizzes: readonly DropoffQuiz[];
  progress: readonly DropoffProgress[];
  answers: readonly DropoffAnswer[];
  now: Date;
}): LessonDropoff {
  const position = new Map(input.quizzes.map((quiz, index) => [quiz.id, index]));
  const answers = input.answers.filter((a) => position.has(a.quizId));

  const steps: QuizStep[] = input.quizzes.map((quiz, index) => ({
    id: quiz.id,
    position: index + 1,
    question: quiz.question,
    answered: 0,
    correct: 0,
    stoppedAfter: 0,
  }));
  let correctAnswers = 0;
  for (const answer of answers) {
    const step = steps[position.get(answer.quizId) ?? -1];
    if (step === undefined) continue;
    step.answered++;
    if (answer.correct) {
      step.correct++;
      correctAnswers++;
    }
  }

  // Each learner's furthest quiz: the one furthest in the lesson, which is
  // where the lesson let them reach, whatever order they answered in.
  const furthest = new Map<string, number>();
  for (const answer of answers) {
    const at = position.get(answer.quizId) ?? -1;
    if (at > (furthest.get(answer.userId) ?? -1)) furthest.set(answer.userId, at);
  }

  // A row that says "not started" is not a learner who opened the lesson.
  const opened = input.progress.filter((row) => row.status !== "NOT_STARTED");
  const stallBefore = input.now.getTime() - STALL_DAYS * DAY_MS;
  let completed = 0;
  let stalled = 0;
  let ongoing = 0;
  let stoppedBeforeFirst = 0;
  for (const row of opened) {
    if (row.status === "COMPLETED") {
      completed++;
      continue;
    }
    if (row.lastAccessedAt.getTime() > stallBefore) {
      ongoing++;
      continue;
    }
    stalled++;
    const at = furthest.get(row.userId);
    const step = at === undefined ? undefined : steps[at];
    if (step === undefined) stoppedBeforeFirst++;
    else step.stoppedAfter++;
  }

  return {
    started: opened.length,
    completed,
    stalled,
    ongoing,
    stoppedBeforeFirst,
    steps,
    answers: answers.length,
    correctAnswers,
  };
}

export interface HardestQuizHint {
  position: number;
  question: string;
  answered: number;
  successPct: number;
}

export interface ClassLessonDropoffSummary {
  started: number;
  completed: number;
  stalled: number;
  quizSuccessPct: number | null;
  hardestQuiz: HardestQuizHint | null;
}

/**
 * Distils a class-scoped dropoff funnel into the metrics a teacher reads on
 * an assignment row: stalled count, overall quiz pass rate, and the single
 * hardest quiz (< 65% pass rate) when enough answers exist.
 */
export function summarizeClassDropoff(funnel: LessonDropoff): ClassLessonDropoffSummary {
  const quizSuccessPct =
    funnel.answers > 0 ? Math.round((funnel.correctAnswers / funnel.answers) * 100) : null;

  let hardestQuiz: HardestQuizHint | null = null;
  for (const step of funnel.steps) {
    if (step.answered === 0) continue;
    const pct = Math.round((step.correct / step.answered) * 100);
    if (pct >= 65) continue;
    if (
      hardestQuiz === null ||
      pct < hardestQuiz.successPct ||
      (pct === hardestQuiz.successPct && step.answered > hardestQuiz.answered)
    ) {
      hardestQuiz = {
        position: step.position,
        question: step.question,
        answered: step.answered,
        successPct: pct,
      };
    }
  }

  return {
    started: funnel.started,
    completed: funnel.completed,
    stalled: funnel.stalled,
    quizSuccessPct,
    hardestQuiz,
  };
}

export interface LessonHealthInput {
  id: string;
  title: string;
  slug: string;
  category: string;
  averageRating: number | null;
  ratingCount: number;
  started: number;
  completed: number;
  stalled: number;
  quizAnswers: number;
  quizCorrect: number;
  openReports: number;
}

export type LessonReworkSignal = "Abandon élevé" | "Note basse" | "Signalements" | "Quiz difficile";

export interface LessonHealthRow extends LessonHealthInput {
  abandonmentPct: number | null;
  quizSuccessPct: number | null;
  priorityScore: number;
  signals: LessonReworkSignal[];
}

/**
 * Scores and ranks published catalogue lessons by urgency to rework.
 * Combines learner abandonment (>= 3 started), low ratings (< 4.0 with >= 2
 * ratings), open quiz reports, and low quiz pass rates (< 55% with >= 5 answers).
 */
export function rankLessonsToRework(rows: readonly LessonHealthInput[]): LessonHealthRow[] {
  return rows
    .map((row): LessonHealthRow => {
      const abandonmentPct = row.started > 0 ? Math.round((row.stalled / row.started) * 100) : null;
      const quizSuccessPct =
        row.quizAnswers > 0 ? Math.round((row.quizCorrect / row.quizAnswers) * 100) : null;

      let score = 0;
      const signals: LessonReworkSignal[] = [];

      if (row.openReports > 0) {
        score += Math.min(40, row.openReports * 20);
        signals.push("Signalements");
      }
      if (row.started >= 3 && abandonmentPct !== null && abandonmentPct >= 25) {
        score += Math.min(35, Math.round(abandonmentPct * 0.5));
        signals.push("Abandon élevé");
      }
      if (row.ratingCount >= 2 && row.averageRating !== null && row.averageRating < 4.0) {
        score += Math.min(30, Math.round((4.0 - row.averageRating) * 15));
        signals.push("Note basse");
      }
      if (row.quizAnswers >= 5 && quizSuccessPct !== null && quizSuccessPct < 55) {
        score += Math.min(25, Math.round((55 - quizSuccessPct) * 0.6));
        signals.push("Quiz difficile");
      }

      return {
        ...row,
        abandonmentPct,
        quizSuccessPct,
        priorityScore: score,
        signals,
      };
    })
    .sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        b.openReports - a.openReports ||
        (b.abandonmentPct ?? -1) - (a.abandonmentPct ?? -1) ||
        a.title.localeCompare(b.title, "fr"),
    );
}
