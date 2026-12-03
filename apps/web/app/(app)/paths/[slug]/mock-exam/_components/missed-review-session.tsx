"use client";

import React, { useState } from "react";
import { optionKey, type MockReviewItem } from "@cyberlearn/lib/exam/mock";
import { IconArrowLeft, IconArrowRight, IconCheck, IconCross, IconInfo } from "./mock-exam-bits";

export function missedItemsOf(review: readonly MockReviewItem[]): MockReviewItem[] {
  return review.filter((item) => !item.right);
}

interface Props {
  pathTitle: string;
  items: readonly MockReviewItem[];
  onClose: () => void;
}

/**
 * Targeted active-recall drill built from the questions missed (or left blank)
 * in a mock exam. Runs in rounds until the learner clears every remaining miss.
 */
export function MissedReviewSession({ pathTitle, items, onClose }: Props): React.ReactElement {
  const [queue, setQueue] = useState<readonly MockReviewItem[]>(items);
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [cleared, setCleared] = useState(0);
  const [stillMissed, setStillMissed] = useState<MockReviewItem[]>([]);

  const done = cursor >= queue.length;
  const current = queue[cursor];

  const handlePick = (optionIndex: number): void => {
    if (!current || picked !== null) return;
    setPicked(optionIndex);
    if (optionIndex === current.correct) {
      setCleared((c) => c + 1);
    } else {
      setStillMissed((prev) => [...prev, current]);
    }
  };

  const handleNext = (): void => {
    setPicked(null);
    setCursor((i) => i + 1);
  };

  const handleRetryRemaining = (): void => {
    setQueue(stillMissed);
    setCursor(0);
    setPicked(null);
    setCleared(0);
    setStillMissed([]);
  };

  if (done) {
    const remaining = stillMissed.length;
    return (
      <section className="mkx-drill" aria-label="Bilan de révision des erreurs">
        <p className="mkx-eyebrow">Révision ciblée · {pathTitle}</p>
        <h1 className="pg-title">
          {remaining === 0
            ? "Toutes tes erreurs sont corrigées."
            : `${String(cleared)} corrigée${cleared > 1 ? "s" : ""} sur ${String(queue.length)}.`}
        </h1>
        <p className="mkx-note">
          {remaining === 0
            ? "Tu as repris chaque question ratée avec la bonne réponse."
            : `Il reste ${String(remaining)} question${remaining > 1 ? "s" : ""} à consolider avant de repasser l'examen.`}
        </p>
        <div className="mkx-actions">
          {remaining > 0 ? (
            <button type="button" className="btn btn--accent" onClick={handleRetryRemaining}>
              Rejouer les {remaining} erreur{remaining > 1 ? "s" : ""} restante
              {remaining > 1 ? "s" : ""}
              <IconArrowRight />
            </button>
          ) : null}
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            <IconArrowLeft />
            Retour à la correction
          </button>
        </div>
      </section>
    );
  }

  if (!current) {
    return (
      <section className="mkx-drill">
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          <IconArrowLeft />
          Retour à la correction
        </button>
      </section>
    );
  }

  const answered = picked !== null;
  const isRight = answered && picked === current.correct;

  return (
    <section className="mkx-drill" aria-label="Revoir mes erreurs">
      <div className="mkx-drill__top">
        <div>
          <p className="mkx-eyebrow">
            Revoir mes erreurs · {String(cursor + 1)} / {String(queue.length)} · {current.domain}
          </p>
          <h1 className="mkx-drill__title">{pathTitle}</h1>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
          <IconArrowLeft />
          Retour à la correction
        </button>
      </div>

      <article className="mkx-q" data-answered={answered ? "true" : "false"}>
        <div className="mkx-q__head">
          <span>
            Question <b>{String(current.index + 1).padStart(2, "0")}</b>
          </span>
          <span className="mkx-q__state">
            {answered ? (isRight ? "Corrigée" : "À revoir") : "Choisis ta réponse"}
          </span>
        </div>
        <h2 className="mkx-q__text">{current.question}</h2>

        <div className="mkx-drill__opts" role="group" aria-label="Choix de réponse">
          {current.options.map((opt, idx) => {
            const tone = !answered
              ? undefined
              : idx === current.correct
                ? "ok"
                : idx === picked
                  ? "low"
                  : undefined;
            return (
              <button
                key={`${String(idx)}-${opt}`}
                type="button"
                className="mkx-drill__opt"
                data-tone={tone}
                disabled={answered}
                onClick={() => {
                  handlePick(idx);
                }}
              >
                <span className="mkx-ans__key">{optionKey(idx)}</span>
                <span className="mkx-ans__text">{opt}</span>
                {answered && idx === current.correct ? (
                  <span className="mkx-drill__icon" aria-hidden="true">
                    <IconCheck />
                  </span>
                ) : answered && idx === picked ? (
                  <span className="mkx-drill__icon" aria-hidden="true">
                    <IconCross />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {answered ? (
          <div className="mkx-drill__feedback" role="status">
            <p className="mkx-drill__verdict" data-tone={isRight ? "ok" : "low"}>
              {isRight
                ? "Bonne réponse ! Tu as corrigé cette erreur."
                : `La bonne réponse était ${optionKey(current.correct)}.`}
            </p>
            {current.explanation ? (
              <div className="mkx-explain">
                <IconInfo />
                <p className="mkx-explain__txt">
                  <span className="mkx-explain__lbl">Explication</span>
                  {current.explanation}
                </p>
              </div>
            ) : null}
            <div className="mkx-actions">
              <button type="button" className="btn btn--accent" onClick={handleNext}>
                {cursor + 1 < queue.length ? "Question suivante" : "Voir le bilan"}
                <IconArrowRight />
              </button>
            </div>
          </div>
        ) : null}
      </article>
    </section>
  );
}
