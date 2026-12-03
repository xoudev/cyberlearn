"use client";

import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import "../exam.css";
import {
  clearDraft,
  loadDraft,
  restoreExamAnswers,
  saveDraft,
} from "@cyberlearn/lib/exam/answers-draft";
import "@/components/assessment-workspace.css";
import { browserDraftStorage } from "@/lib/exam/answers-draft-storage";
import { START_FAILED, SUBMIT_FAILED } from "@/lib/exam/network-messages";
import {
  type StartQuizResult,
  type SubmitQuizResult,
  startQuizAttempt,
  submitQuizAttempt,
} from "../../_actions/quiz-actions";
import { IntroScreen } from "./exam-intro";
import { ResultsScreen, RetryAfterWait } from "./exam-results";
import type { Question } from "./exam-shared";
import { TakingScreen } from "./exam-taking";

export { RetryAfterWait };

interface Props {
  pathId: string;
  pathSlug: string;
  pathTitle: string;
  refCode: string;
  hasQuiz: boolean;
  lessonsComplete: boolean;
  pathCompleted: boolean;
  certPublicId: string | null;
  questionCount: number;
  passThreshold: number;
  timeLimitMinutes: number;
  resumeStartedAtMs: number | null;
  cooldownUntilMs: number | null;
}

export function ExamFlow(props: Props): React.JSX.Element {
  const {
    pathId,
    pathSlug,
    pathTitle,
    refCode,
    hasQuiz,
    lessonsComplete,
    pathCompleted,
    certPublicId,
    questionCount,
    passThreshold,
    timeLimitMinutes,
    resumeStartedAtMs,
    cooldownUntilMs,
  } = props;

  const router = useRouter();
  const [phase, setPhase] = useState<"intro" | "taking" | "results">("intro");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubmitQuizResult | null>(null);
  const [timeUsed, setTimeUsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(timeLimitMinutes * 60);
  const submittingRef = useRef(false);
  // The hand-in at zero is tried once: if it fails, "Terminer l'examen" stays to
  // try again, rather than a request and a refresh every second until the rate
  // limit refuses (the mock exam guards it the same way).
  const autoSentRef = useRef(false);
  const resumedRef = useRef(false);
  // The start of an attempt already running, until this screen has taken it up:
  // asking again after a failed resume must not give it a fresh half hour.
  const runningStartRef = useRef(resumeStartedAtMs);

  const doSubmit = useCallback(
    async (auto: boolean) => {
      if (!attemptId || submittingRef.current) return;
      submittingRef.current = true;
      setBusy(true);
      setError(null);
      const usedSeconds =
        deadlineMs === null
          ? timeLimitMinutes * 60
          : Math.min(
              timeLimitMinutes * 60,
              Math.max(0, timeLimitMinutes * 60 - Math.ceil((deadlineMs - Date.now()) / 1000)),
            );
      let res: SubmitQuizResult;
      try {
        res = await submitQuizAttempt(attemptId, answers);
      } catch {
        // The call itself failed (the network, a deploy): the copy is not in,
        // and the answers are all still here, and on this device. The screen
        // used to stay on "Envoi…" for good, the clock running, with nothing to
        // press: the button is back, to try again by hand.
        submittingRef.current = false;
        setBusy(false);
        setError(SUBMIT_FAILED);
        return;
      }
      setBusy(false);
      if (!res.ok) {
        submittingRef.current = false;
        setError(res.error ?? "Soumission impossible.");
        if (auto) router.refresh();
        return;
      }
      // The copy is in: no draft of it is kept.
      void clearDraft(browserDraftStorage, "exam", attemptId);
      setTimeUsed(usedSeconds);
      setResult(res);
      setPhase("results");
      setDeadlineMs(null);
      if (res.passed) router.refresh();
    },
    [attemptId, answers, deadlineMs, timeLimitMinutes, router],
  );

  // Countdown, anchored to the server startedAt (via deadlineMs). Auto-submits at 0.
  useEffect(() => {
    if (phase !== "taking" || deadlineMs === null) return;
    const tick = () => {
      const r = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setRemaining(r);
      if (r <= 0 && !autoSentRef.current) {
        autoSentRef.current = true;
        void doSubmit(true);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      clearInterval(id);
    };
  }, [phase, deadlineMs, doSubmit]);

  const begin = useCallback(
    (anchorMs: number) => {
      setBusy(true);
      setError(null);
      // A copy handed in leaves the guards up; the next attempt starts without them.
      submittingRef.current = false;
      autoSentRef.current = false;
      void (async () => {
        let res: StartQuizResult;
        try {
          res = await startQuizAttempt(pathId);
        } catch {
          // The call itself failed: no copy was drawn. The rules are back
          // with the button, instead of a screen stuck on "Préparation…".
          setBusy(false);
          setError(START_FAILED);
          return;
        }
        if (!res.ok || !res.attemptId || !res.questions) {
          setBusy(false);
          setError(res.error ?? "Impossible de démarrer l'examen.");
          return;
        }
        // A copy taken up again after a reload gets back the answers it had.
        // Only the ones that belong to it: the server refuses a copy with an
        // answer it does not know.
        const kept = restoreExamAnswers(
          await loadDraft(browserDraftStorage, "exam", res.attemptId),
          res.questions,
        );
        setBusy(false);
        runningStartRef.current = null;
        setAttemptId(res.attemptId);
        setQuestions(res.questions);
        setIndex(0);
        setAnswers(kept);
        setDeadlineMs(anchorMs + timeLimitMinutes * 60_000);
        setPhase("taking");
      })();
    },
    [pathId, timeLimitMinutes],
  );

  // Resume an in-progress attempt on mount (countdown continues from server time).
  useEffect(() => {
    if (resumeStartedAtMs !== null && !resumedRef.current) {
      resumedRef.current = true;
      begin(resumeStartedAtMs);
    }
  }, [resumeStartedAtMs, begin]);

  // The answers are kept on this device as they are given, so that a reload of
  // the page, what a screen that stops answering invites, takes the attempt up
  // again with them instead of with a blank copy. Dropped once the copy is in.
  useEffect(() => {
    if (phase !== "taking" || attemptId === null || Object.keys(answers).length === 0) return;
    void saveDraft(browserDraftStorage, "exam", attemptId, answers);
  }, [phase, attemptId, answers]);

  if (phase === "taking") {
    return (
      <TakingScreen
        pathTitle={pathTitle}
        questionCount={questions.length}
        index={index}
        questions={questions}
        answers={answers}
        remaining={remaining}
        busy={busy}
        error={error}
        timeLimitMinutes={timeLimitMinutes}
        onSelect={(qid, oid) => {
          setAnswers((a) => ({ ...a, [qid]: oid }));
        }}
        onGoto={(i) => {
          setIndex(i);
        }}
        onPrev={() => {
          setIndex((i) => Math.max(0, i - 1));
        }}
        onNext={() => {
          setIndex((i) => Math.min(questions.length - 1, i + 1));
        }}
        onFinish={() => {
          void doSubmit(false);
        }}
      />
    );
  }

  if (phase === "results" && result) {
    return (
      <ResultsScreen
        pathSlug={pathSlug}
        pathTitle={pathTitle}
        result={result}
        questions={questions}
        timeUsed={timeUsed}
        passThreshold={passThreshold}
        certPublicId={certPublicId}
        onRetry={() => {
          // Back to the rules, read again from the server: the page's own
          // cooldown dates from when it loaded, before this attempt.
          setResult(null);
          setPhase("intro");
          router.refresh();
        }}
      />
    );
  }

  return (
    <IntroScreen
      pathSlug={pathSlug}
      pathTitle={pathTitle}
      refCode={refCode}
      hasQuiz={hasQuiz}
      lessonsComplete={lessonsComplete}
      pathCompleted={pathCompleted}
      certPublicId={certPublicId}
      questionCount={questionCount}
      passThreshold={passThreshold}
      timeLimitMinutes={timeLimitMinutes}
      cooldownUntilMs={cooldownUntilMs}
      busy={busy}
      error={error}
      onStart={() => {
        begin(runningStartRef.current ?? Date.now());
      }}
    />
  );
}
