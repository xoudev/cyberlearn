"use client";

import Link from "next/link";
import React from "react";
import { BastionLogo } from "@/components/bastion-logo";
import { profileTabHref } from "@cyberlearn/lib/social/profile-tabs";
import { unlockDateLabel } from "@/lib/exam/cooldown-label";
import { IcoArrowRight, IcoShield, useHydrated } from "./exam-shared";

export function IntroScreen(props: {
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
  cooldownUntilMs: number | null;
  busy: boolean;
  error: string | null;
  onStart: () => void;
}): React.JSX.Element {
  const {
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
    cooldownUntilMs,
    busy,
    error,
    onStart,
  } = props;

  const hydrated = useHydrated();
  const passNeeded = Math.ceil((questionCount * passThreshold) / 100);
  const startDisabled =
    busy || !hasQuiz || !lessonsComplete || pathCompleted || cooldownUntilMs !== null;

  let statusNote: string | null = null;
  if (!hasQuiz) statusNote = "Aucun examen actif pour ce parcours.";
  else if (pathCompleted) statusNote = null;
  else if (!lessonsComplete)
    statusNote = "Termine toutes les leçons du parcours pour débloquer l'examen.";
  else if (cooldownUntilMs !== null)
    statusNote = hydrated
      ? `Examen déjà passé récemment : nouvelle tentative possible le ${unlockDateLabel(cooldownUntilMs)}.`
      : "Examen déjà passé récemment : réessaie après le délai d'attente (48 h).";

  return (
    <div className="exam-root learning-catalogue learning-workspace assessment-workspace">
      <div className="exam-stage">
        <div className="exam-frame">
          <header className="assessment-brand">
            <BastionLogo size={36} />
            <span>CyberLearn / Examen final</span>
            <span className="assessment-brand__reference">{refCode}</span>
          </header>
          <div className="exam-body">
            <section className="exam-left">
              <p className="exam-eyebrow">Valider tes acquis</p>
              <h1 className="exam-title">
                {pathTitle}
                <span>.</span>
              </h1>
              <p className="exam-brief">
                Une épreuve chronométrée pour valider le parcours et obtenir ton certificat
                vérifiable. Lis les conditions avant de commencer.
              </p>
              <div className="exam-departure">
                <dl className="exam-stats">
                  <div className="exam-stat">
                    <dt>Questions</dt>
                    <dd>{questionCount}</dd>
                  </div>
                  <div className="exam-stat">
                    <dt>Minutes</dt>
                    <dd>{timeLimitMinutes}</dd>
                  </div>
                  <div className="exam-stat">
                    <dt>Pour réussir</dt>
                    <dd>
                      {passThreshold}
                      <span> %</span>
                    </dd>
                  </div>
                </dl>
                <div className="exam-cta-row">
                  {pathCompleted ? (
                    <Link
                      className="exam-start"
                      href={
                        certPublicId ? `/verify/${certPublicId}` : profileTabHref("certificats")
                      }
                    >
                      Voir mon certificat {IcoArrowRight}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="exam-start"
                      onClick={onStart}
                      disabled={startDisabled}
                    >
                      {busy ? "Préparation…" : "Commencer l'examen"}
                      {!busy && IcoArrowRight}
                    </button>
                  )}
                  <Link href={`/paths/${pathSlug}`} className="exam-back">
                    Retour au parcours
                  </Link>
                </div>
                {statusNote && (
                  <p className="assessment-notice" role="status">
                    {statusNote}
                  </p>
                )}
                {error && (
                  <p className="assessment-error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </section>
            <aside className="exam-right">
              <h2>Avant de te lancer.</h2>
              <ol className="assessment-rules">
                <li>
                  <h3>Des questions tirées au sort</h3>
                  <p>
                    {hasQuiz
                      ? `${String(questionCount)} questions choisies dans le questionnaire du parcours. Une seule réponse par question.`
                      : "Le questionnaire de ce parcours n’est pas encore disponible."}
                  </p>
                </li>
                <li>
                  <h3>Un chrono sans pause</h3>
                  <p>
                    {timeLimitMinutes} minutes dès le lancement. À zéro, ta copie est rendue
                    automatiquement.
                  </p>
                </li>
                <li>
                  <h3>Un seuil à atteindre</h3>
                  <p>
                    {hasQuiz
                      ? `${String(passNeeded)} bonnes réponses sur ${String(questionCount)} pour atteindre ${String(passThreshold)} % et valider l’examen.`
                      : "Le seuil de réussite s’appliquera quand le questionnaire sera disponible."}
                  </p>
                </li>
                <li>
                  <h3>Une tentative à la fois</h3>
                  <p>En cas d’échec, un délai de 48 h s’applique avant de pouvoir réessayer.</p>
                </li>
              </ol>
              <p className="exam-note">
                {IcoShield}
                <span>
                  <b>Charte d’honneur.</b> En commençant, tu certifies passer cet examen seul, sans
                  aide extérieure.
                </span>
              </p>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
