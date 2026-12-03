import { describe, expect, it } from "vitest";
import {
  lessonDropoff,
  rankLessonsToRework,
  summarizeClassDropoff,
  type LessonHealthInput,
} from "../dropoff";

const NOW = new Date("2026-12-03T12:00:00Z");
const OLD = new Date("2026-11-20T12:00:00Z");
const RECENT = new Date("2026-12-02T12:00:00Z");

describe("summarizeClassDropoff", () => {
  it("surfaces stalled learners, overall quiz rate, and the hardest failing quiz", () => {
    const funnel = lessonDropoff({
      quizzes: [
        { id: "q1", question: "Quel protocole est sans connexion ?" },
        { id: "q2", question: "Comment fonctionne le handshake TCP ?" },
      ],
      progress: [
        { userId: "u1", status: "COMPLETED", lastAccessedAt: RECENT },
        { userId: "u2", status: "IN_PROGRESS", lastAccessedAt: OLD },
        { userId: "u3", status: "IN_PROGRESS", lastAccessedAt: OLD },
      ],
      answers: [
        { userId: "u1", quizId: "q1", correct: true, answeredAt: RECENT },
        { userId: "u1", quizId: "q2", correct: true, answeredAt: RECENT },
        { userId: "u2", quizId: "q1", correct: true, answeredAt: OLD },
        { userId: "u2", quizId: "q2", correct: false, answeredAt: OLD },
        { userId: "u3", quizId: "q2", correct: false, answeredAt: OLD },
      ],
      now: NOW,
    });

    const summary = summarizeClassDropoff(funnel);
    expect(summary.started).toBe(3);
    expect(summary.completed).toBe(1);
    expect(summary.stalled).toBe(2);
    expect(summary.quizSuccessPct).toBe(60);
    expect(summary.hardestQuiz).toEqual({
      position: 2,
      question: "Comment fonctionne le handshake TCP ?",
      answered: 3,
      successPct: 33,
    });
  });

  it("omits hardestQuiz when every answered quiz passes 65%", () => {
    const funnel = lessonDropoff({
      quizzes: [{ id: "q1", question: "Port SSH ?" }],
      progress: [{ userId: "u1", status: "COMPLETED", lastAccessedAt: RECENT }],
      answers: [{ userId: "u1", quizId: "q1", correct: true, answeredAt: RECENT }],
      now: NOW,
    });
    const summary = summarizeClassDropoff(funnel);
    expect(summary.quizSuccessPct).toBe(100);
    expect(summary.hardestQuiz).toBeNull();
  });
});

describe("rankLessonsToRework", () => {
  const base: LessonHealthInput = {
    id: "l-ok",
    title: "Leçon saine",
    slug: "lecon-saine",
    category: "DEV",
    averageRating: 4.8,
    ratingCount: 12,
    started: 30,
    completed: 28,
    stalled: 1,
    quizAnswers: 40,
    quizCorrect: 36,
    openReports: 0,
  };

  it("ranks lessons with open reports, high abandonment, low ratings, and hard quizzes first", () => {
    const critical: LessonHealthInput = {
      ...base,
      id: "l-crit",
      title: "Leçon urgente",
      slug: "lecon-urgente",
      averageRating: 2.5,
      ratingCount: 6,
      started: 20,
      completed: 6,
      stalled: 12,
      quizAnswers: 20,
      quizCorrect: 7,
      openReports: 2,
    };
    const lowRatingOnly: LessonHealthInput = {
      ...base,
      id: "l-rate",
      title: "Note moyenne basse",
      slug: "note-basse",
      averageRating: 3.0,
      ratingCount: 4,
    };

    const ranked = rankLessonsToRework([base, lowRatingOnly, critical]);
    expect(ranked.map((r) => r.id)).toEqual(["l-crit", "l-rate", "l-ok"]);
    expect(ranked[0]?.signals).toEqual([
      "Signalements",
      "Abandon élevé",
      "Note basse",
      "Quiz difficile",
    ]);
    expect(ranked[1]?.signals).toEqual(["Note basse"]);
    expect(ranked[2]?.priorityScore).toBe(0);
    expect(ranked[2]?.signals).toEqual([]);
  });
});
