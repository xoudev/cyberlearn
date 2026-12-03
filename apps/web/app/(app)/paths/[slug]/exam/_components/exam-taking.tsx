"use client";

import React from "react";
import { BastionLogo } from "@/components/bastion-logo";
import { ProgressBar } from "@/components/progress-bar";
import {
  fmtClock,
  IcoArrowLeft,
  IcoCheck,
  IcoClock,
  IcoNext,
  OPTION_KEYS,
  pad2,
  type Question,
} from "./exam-shared";

export function TakingScreen(props: {
  pathTitle: string;
  questionCount: number;
  index: number;
  questions: Question[];
  answers: Record<string, string>;
  remaining: number;
  busy: boolean;
  error: string | null;
  timeLimitMinutes: number;
  onSelect: (qid: string, oid: string) => void;
  onGoto: (i: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onFinish: () => void;
}): React.JSX.Element {
  const {
    pathTitle,
    questionCount,
    index,
    questions,
    answers,
    remaining,
    busy,
    error,
    onSelect,
    onGoto,
    onPrev,
    onNext,
    onFinish,
  } = props;
  const q = questions[index];
  // Once time is up the copy can be handed in from any question: the one
  // sent at zero may have failed, and this is the way to send it again.
  const last = index === questionCount - 1 || remaining <= 0;
  const low = remaining <= 5 * 60;
  const pct = questionCount > 0 ? ((index + 1) / questionCount) * 100 : 0;

  return (
    <div className="exam-root exam-root--fixed learning-catalogue learning-workspace assessment-workspace">
      <div className="q-app">
        <header className="q-topbar">
          <div className="q-exam">
            <span className="q-exam__mark">
              <BastionLogo size={32} />
            </span>
            <span className="q-exam__txt">
              <span className="q-exam__label">Examen final</span>
              <span className="q-exam__name">{pathTitle}</span>
            </span>
          </div>

          <div className="q-progress">
            <div className="q-progress__count">
              Question <b>{pad2(index + 1)}</b> <span className="tot">/ {questionCount}</span>
            </div>
            <ProgressBar
              value={pct}
              animated
              className="q-progress__bar"
              label={`Question ${String(index + 1)} sur ${String(questionCount)}`}
            />
          </div>

          <div className={`q-timer${low ? " is-low" : ""}`}>
            <span className="q-timer__ico">{IcoClock}</span>
            <span className="q-timer__val">{fmtClock(remaining)}</span>
          </div>
        </header>

        <main className="q-main">
          <div className="q-stage">
            <div className="q-card">
              <div className="q-eyebrow">
                Question {pad2(index + 1)} <span className="pts">· {questionCount} au total</span>
              </div>
              <h1 className="q-text">{q?.question}</h1>
              <div className="q-options">
                {q?.options.map((o, i) => {
                  const selected = answers[q.id] === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      className={`q-opt${selected ? " is-selected" : ""}`}
                      aria-pressed={selected}
                      onClick={() => {
                        onSelect(q.id, o.id);
                      }}
                    >
                      <span className="q-opt__key">
                        <span>{OPTION_KEYS[i] ?? String(i + 1)}</span>
                      </span>
                      <span className="q-opt__text">{o.text}</span>
                      <span className="q-opt__check">{IcoCheck}</span>
                    </button>
                  );
                })}
              </div>
              {error && (
                <p role="alert" className="q-error">
                  {error}
                </p>
              )}
            </div>
          </div>
        </main>

        <nav className="q-nav">
          <button type="button" className="btn btn--ghost" onClick={onPrev} disabled={index === 0}>
            {IcoArrowLeft}
            Précédent
          </button>

          <div className="q-dots">
            {questions.map((qq, i) => {
              const answered = answers[qq.id] != null;
              const cls = `q-dot${answered ? " is-answered" : ""}${i === index ? " is-current" : ""}`;
              return (
                <button
                  key={qq.id}
                  type="button"
                  className={cls}
                  title={`Question ${pad2(i + 1)}`}
                  onClick={() => {
                    onGoto(i);
                  }}
                >
                  <span>{pad2(i + 1)}</span>
                </button>
              );
            })}
          </div>

          {last ? (
            <button type="button" className="btn btn--accent" onClick={onFinish} disabled={busy}>
              {busy ? "Envoi…" : "Terminer l'examen"}
              {!busy && IcoCheck}
            </button>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={onNext}>
              Suivant
              {IcoNext}
            </button>
          )}
        </nav>
      </div>
    </div>
  );
}
