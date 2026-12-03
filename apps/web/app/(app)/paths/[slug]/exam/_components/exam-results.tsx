"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import { profileTabHref } from "@cyberlearn/lib/social/profile-tabs";
import { Crumb } from "@/components/crumb";
import { ProgressBar } from "@/components/progress-bar";
import { unlockDateLabel, waitLeftLabel } from "@/lib/exam/cooldown-label";
import type { SubmitQuizResult } from "../../_actions/quiz-actions";
import {
  fmtClock,
  IcoClock,
  OPTION_KEYS,
  pad2,
  type Question,
  type ReviewItem,
} from "./exam-shared";

export function ResultsScreen(props: {
  pathSlug: string;
  pathTitle: string;
  result: SubmitQuizResult;
  questions: Question[];
  timeUsed: number;
  passThreshold: number;
  certPublicId: string | null;
  onRetry: () => void;
}): React.JSX.Element {
  const { pathSlug, pathTitle, result, questions, timeUsed, passThreshold, certPublicId, onRetry } =
    props;
  const passed = result.passed === true;
  const score = result.score ?? 0;
  const review = result.results ?? [];
  const okCount = review.filter((r) => r.correct).length;
  const noCount = review.length - okCount;
  const total = review.length;
  const delta = score - passThreshold;

  const qById = new Map(questions.map((q) => [q.id, q]));

  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <div className="exam-root learning-catalogue learning-workspace assessment-workspace">
      <div className={`r-app ${passed ? "is-pass" : "is-fail"}`}>
        <div className="r-wrap">
          <Crumb segments={[pathSlug, "résultats"]} caret={false} />

          <section className="r-hero">
            <div className="assessment-score" aria-label="Score de l’examen">
              <span>Ton résultat</span>
              <strong>
                {score}
                <span> %</span>
              </strong>
              <p>
                {okCount} / {total} réponses correctes
              </p>
              <span>Seuil de réussite : {passThreshold} %</span>
            </div>

            <div className="r-status">
              <span className="r-status__badge">
                <span className="ico">
                  {passed ? (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 8 L7 12 L13 4" />
                    </svg>
                  ) : (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 4 L12 12 M12 4 L4 12" />
                    </svg>
                  )}
                </span>
                {passed ? "Réussi" : "Échoué"}
              </span>

              <h1 className="r-status__title">
                {passed ? "Examen validé." : "Seuil non atteint."}
              </h1>
              <p className="r-status__desc">
                {passed ? (
                  <>
                    {"Bien joué, tu dépasses le seuil de réussite de "}
                    <b>{passThreshold} %</b>
                    {". Le parcours est désormais "}
                    <span className="ac">certifié</span>.
                  </>
                ) : (
                  <>
                    {`Il te manque ${String(Math.abs(delta))} points pour valider. Le seuil de réussite est de `}
                    <span className="ac">{passThreshold} %</span>
                    {" : révise puis retente après le délai d'attente."}
                  </>
                )}
              </p>

              <div className="r-substats">
                <div className="r-substats__cell">
                  <div className="r-substats__val ok">{okCount}</div>
                  <div className="r-substats__lbl">Correctes</div>
                </div>
                <div className="r-substats__cell">
                  <div className="r-substats__val no">{noCount}</div>
                  <div className="r-substats__lbl">Incorrectes</div>
                </div>
                <div className="r-substats__cell">
                  <div className="r-substats__val">{fmtClock(timeUsed)}</div>
                  <div className="r-substats__lbl">Temps utilisé</div>
                </div>
              </div>

              <div className="r-compare">
                <span className="r-compare__txt">Ton score</span>
                <ProgressBar
                  value={score}
                  size="lg"
                  marker={passThreshold}
                  className="r-compare__bar"
                  label={`Ton score, ${String(score)} sur 100, seuil à ${String(passThreshold)}`}
                />
                <span className="r-compare__txt">
                  <b>
                    {delta >= 0 ? "+" : "−"}
                    {Math.abs(delta)} pts
                  </b>{" "}
                  {delta >= 0 ? "au-dessus du seuil" : "sous le seuil"}
                </span>
              </div>

              {passed ? (
                <div className="r-action">
                  <Link
                    className="r-btn r-btn--cert"
                    href={certPublicId ? `/verify/${certPublicId}` : profileTabHref("certificats")}
                  >
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="10" cy="8" r="4" />
                      <path d="M7 11.5 L6 17 L10 15 L14 17 L13 11.5" />
                    </svg>
                    Voir mon certificat
                  </Link>
                  <Link className="r-btn r-btn--ghost" href={`/paths/${pathSlug}`}>
                    Retour au parcours
                  </Link>
                </div>
              ) : (
                <RetryAfterWait
                  untilMs={result.cooldownUntil?.getTime() ?? null}
                  pathSlug={pathSlug}
                  onRetry={onRetry}
                />
              )}
            </div>
          </section>

          {passed && (
            <div className="r-congrats">
              <span className="r-congrats__ico">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="10" cy="8" r="4" />
                  <path d="M7 11.5 L6 17 L10 15 L14 17 L13 11.5" />
                </svg>
              </span>
              <span className="r-congrats__txt">
                <b>Félicitations !</b>
                {` Tu as validé l'examen `}
                <b>{pathTitle}</b>
                {". Ton certificat vérifiable a été ajouté à ton profil."}
              </span>
            </div>
          )}

          <section className="r-review">
            <div className="r-review__head">
              <span className="r-review__title">Correction détaillée</span>
              <div className="r-review__legend">
                <span>
                  <i className="ok" />
                  Correcte
                </span>
                <span>
                  <i className="no" />
                  Incorrecte
                </span>
              </div>
            </div>

            {review.map((r, idx) => (
              <ReviewRow
                key={r.questionId}
                item={r}
                index={idx}
                question={qById.get(r.questionId)}
                open={open[r.questionId] ?? idx === 0}
                onToggle={() => {
                  setOpen((o) => ({ ...o, [r.questionId]: !(o[r.questionId] ?? idx === 0) }));
                }}
              />
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * After a fail: the next attempt, locked until the wait is over and counting
 * down to it, then open. Rendered only after a copy is handed in, never on the
 * server, so reading the clock here cannot upset hydration.
 */
export function RetryAfterWait(props: {
  untilMs: number | null;
  pathSlug: string;
  onRetry: () => void;
}): React.JSX.Element {
  const { untilMs, pathSlug, onRetry } = props;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const waiting = untilMs !== null && untilMs > nowMs;

  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [waiting]);

  return (
    <>
      <div className="r-action">
        {waiting ? (
          <button type="button" className="r-btn r-btn--retry" disabled>
            <span className="lock">
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3.5" y="7" width="9" height="6.5" rx="1" />
                <path d="M5.2 7 V5 C5.2 3.4 6.4 2.2 8 2.2 C9.6 2.2 10.8 3.4 10.8 5 V7" />
              </svg>
            </span>
            Réessayer dans {waitLeftLabel(untilMs - nowMs)}
          </button>
        ) : (
          <button type="button" className="r-btn r-btn--cert" onClick={onRetry}>
            Réessayer l&apos;examen
          </button>
        )}
        <Link className="r-btn r-btn--ghost" href={`/paths/${pathSlug}`}>
          Revoir le parcours
        </Link>
      </div>
      {waiting && (
        <div className="r-cooldown">
          {IcoClock}
          <span>
            {"Une seule tentative à la fois. Nouvelle tentative possible le "}
            <b>{unlockDateLabel(untilMs)}</b>
            {" : révise les modules avant de réessayer."}
          </span>
        </div>
      )}
    </>
  );
}

function ReviewRow(props: {
  item: ReviewItem;
  index: number;
  question: Question | undefined;
  open: boolean;
  onToggle: () => void;
}): React.JSX.Element {
  const { item, index, question, open, onToggle } = props;
  const wrong = !item.correct;

  return (
    <div className={`r-q${wrong ? " is-wrong" : ""}${open ? " is-open" : ""}`}>
      <button type="button" className="r-q__head" onClick={onToggle} aria-expanded={open}>
        <span className="r-q__mark">
          {wrong ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4 L12 12 M12 4 L4 12" />
            </svg>
          ) : (
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 8 L7 12 L13 4" />
            </svg>
          )}
        </span>
        <span>
          <span className="r-q__num">
            Question {pad2(index + 1)} · {wrong ? "Incorrecte" : "Correcte"}
          </span>
          <span className="r-q__q">{question?.question ?? "Question"}</span>
        </span>
        <span className="r-q__chev">
          <svg
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 3 L11 8 L6 13" />
          </svg>
        </span>
      </button>

      <div className="r-q__body">
        <div className="r-q__answers">
          {(question?.options ?? []).map((o, i) => {
            const isSelected = item.selected === o.id;
            let cls = "";
            let tag: string | null = null;
            if (isSelected && item.correct) {
              cls = "r-ans--correct";
              tag = "Bonne réponse";
            } else if (isSelected && wrong) {
              cls = "r-ans--chosen-wrong";
              tag = "Ta réponse";
            }
            return (
              <div key={o.id} className={`r-ans ${cls}`}>
                <span className="r-ans__key">{OPTION_KEYS[i] ?? String(i + 1)}</span>
                <span className="r-ans__text">{o.text}</span>
                {tag && <span className="r-ans__tag">{tag}</span>}
              </div>
            );
          })}
          {item.selected === null && (
            <div className="r-ans r-ans--chosen-wrong">
              <span className="r-ans__key">-</span>
              <span className="r-ans__text">Aucune réponse donnée</span>
              <span className="r-ans__tag">Ta réponse</span>
            </div>
          )}
        </div>

        {item.explanation != null && item.explanation !== "" && (
          <div className="r-explain">
            <span className="r-explain__ico">
              <svg
                width="16"
                height="16"
                viewBox="0 0 18 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="9" cy="9" r="7" />
                <path d="M9 8 V13 M9 5.5 V5.6" />
              </svg>
            </span>
            <div className="r-explain__txt">
              <span className="lbl">Explication</span>
              {item.explanation}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
