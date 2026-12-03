"use client";

import React, { useActionState, useState, useOptimistic, useTransition } from "react";
import Link from "next/link";
import {
  updateChallengeAction,
  setChallengeActiveAction,
  deleteChallengeAction,
} from "../../../_actions/challenge-admin-actions";
import type { ChallengeFormState } from "../../../_actions/challenge-admin-actions";
import {
  ChallengeFormFields,
  type ChallengeOption,
  type ChallengeTypeValue,
} from "../../../_components/challenge-form-fields";
import { useUnsavedChangesGuard } from "@cyberlearn/ui/lesson-studio";
import { Tag } from "../../../../_components/admin-ui";
import { keepFormInput } from "@/lib/form-input";
import { notifyResult } from "@/lib/notify";

interface ChallengeData {
  id: string;
  refCode: string;
  slug: string;
  title: string;
  description: string;
  instructions: string;
  category: "CYBERSEC" | "DEV" | "NETWORK";
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
  type: ChallengeTypeValue;
  xpReward: number;
  timeLimitMin: number;
  maxAttempts: number;
  flag: string | null;
  /** The machine as JSON text, "" when the challenge has none. */
  machine: string;
  starterCode: string | null;
  isActive: boolean;
  orderIndex: number;
  prerequisiteId: string | null;
  attachmentUrl: string | null;
  resourceUrl: string | null;
  solveCount: number;
}

interface Props {
  challenge: ChallengeData;
  prerequisites: ChallengeOption[];
}

const INITIAL: ChallengeFormState = {};

export function EditChallengeForm({ challenge, prerequisites }: Props): React.ReactElement {
  const boundUpdate = updateChallengeAction.bind(null, challenge.id);
  const [state, action, pending] = useActionState(boundUpdate, INITIAL);
  const [type, setType] = useState<ChallengeTypeValue>(challenge.type);
  const [deleteStep, setDeleteStep] = useState(0);
  const [togglePending, startToggle] = useTransition();
  const [deletePending, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [confirmedActive, setConfirmedActive] = useState(challenge.isActive);
  const [optimisticActive, setOptimisticActive] = useOptimistic(confirmedActive);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesGuard(
    dirty && !pending,
    "Des modifications du challenge ne sont pas enregistrées. Quitter cette page ?",
  );

  const markDirty = (): void => {
    setDirty(true);
  };
  const clearDirty = (): void => {
    setDirty(false);
  };
  const fe = state.fieldErrors ?? {};

  function handleToggleActive(): void {
    const next = !optimisticActive;
    startToggle(async () => {
      setOptimisticActive(next);
      const res = await setChallengeActiveAction(challenge.id, next);
      const ok = notifyResult(res, {
        success: next ? "Challenge activé." : "Challenge désactivé.",
        error: "Le challenge n'a pas pu être modifié.",
      });
      if (ok) setConfirmedActive(next);
    });
  }

  function handleDelete(): void {
    if (deleteStep === 0) {
      setDeleteStep(1);
      return;
    }
    startDelete(async () => {
      const result = await deleteChallengeAction(challenge.id);
      if (result.error !== undefined) {
        setDeleteError(result.error);
        setDeleteStep(0);
      }
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      <div
        style={{
          display: "flex",
          gap: 32,
          padding: "16px 20px",
          background: "var(--a-surface)",
          border: "1px solid var(--a-border)",
        }}
      >
        <div>
          <div className="a-meta-label" style={{ marginBottom: 2 }}>
            Résolus
          </div>
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontWeight: 700,
              fontSize: 20,
              color: "var(--a-fg)",
            }}
          >
            {challenge.solveCount}
          </div>
        </div>
        <div>
          <div className="a-meta-label" style={{ marginBottom: 2 }}>
            XP
          </div>
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontWeight: 700,
              fontSize: 20,
              color: "var(--a-fg)",
            }}
          >
            {challenge.xpReward}
          </div>
        </div>
        <div>
          <div className="a-meta-label" style={{ marginBottom: 6 }}>
            Statut
          </div>
          <Tag tone={optimisticActive ? "success" : "neutral"}>
            {optimisticActive ? "Actif" : "Inactif"}
          </Tag>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
          <button
            type="button"
            disabled={togglePending}
            onClick={handleToggleActive}
            className="a-btn a-btn--sm"
            style={{
              background: "transparent",
              border: `1px solid ${optimisticActive ? "var(--a-danger)" : "var(--a-success)"}`,
              color: optimisticActive ? "var(--a-danger)" : "var(--a-success)",
              cursor: togglePending ? "not-allowed" : "pointer",
              opacity: togglePending ? 0.5 : 1,
            }}
          >
            {optimisticActive ? "Désactiver" : "Activer"}
          </button>
        </div>
      </div>

      <form
        action={action}
        onReset={keepFormInput}
        onChange={markDirty}
        onSubmit={clearDirty}
        style={{ display: "flex", flexDirection: "column", gap: 24 }}
      >
        {state.error !== undefined && (
          <p className="a-form-error" role="alert">
            {state.error}
          </p>
        )}
        {Object.keys(fe).length === 0 && state.error === undefined && state !== INITIAL && (
          <p
            className="a-form-notice"
            role="status"
            style={{
              borderLeftColor: "var(--a-success)",
              background: "color-mix(in srgb, var(--a-success) 7%, transparent)",
              color: "var(--a-success)",
            }}
          >
            Modifications enregistrées.
          </p>
        )}

        <ChallengeFormFields
          type={type}
          onTypeChange={setType}
          prerequisites={prerequisites}
          fieldErrors={fe}
          defaults={challenge}
        />

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, paddingTop: 8 }}>
          <Link href="/challenges" className="a-btn a-btn--ghost">
            Retour
          </Link>
          <button type="submit" disabled={pending} className="a-btn a-btn--primary">
            {pending ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </form>

      <div
        style={{
          padding: "20px 24px",
          border: "1px solid var(--a-danger)",
          background: "var(--a-surface)",
        }}
      >
        <h2 className="a-section-title" style={{ color: "var(--a-danger)", marginBottom: 12 }}>
          Zone dangereuse
        </h2>

        {challenge.solveCount > 0 && (
          <p className="a-field-hint" style={{ margin: "0 0 12px" }}>
            Ce challenge a été résolu par {challenge.solveCount} utilisateur
            {challenge.solveCount > 1 ? "s" : ""} et ne peut pas être supprimé.
          </p>
        )}

        {deleteError !== undefined && (
          <p role="alert" style={{ fontSize: 12, color: "var(--a-danger)", margin: "0 0 12px" }}>
            {deleteError}
          </p>
        )}

        <button
          type="button"
          disabled={challenge.solveCount > 0 || deletePending}
          onClick={handleDelete}
          className="a-btn a-btn--danger a-btn--sm"
          style={{
            border: "1px solid var(--a-danger)",
            color: deleteStep === 1 ? "var(--a-ink)" : "var(--a-danger)",
            backgroundColor: deleteStep === 1 ? "var(--a-danger)" : "transparent",
            cursor: challenge.solveCount > 0 || deletePending ? "not-allowed" : "pointer",
            opacity: challenge.solveCount > 0 ? 0.4 : 1,
          }}
        >
          {deletePending
            ? "Suppression..."
            : deleteStep === 1
              ? "Confirmer la suppression"
              : "Supprimer le challenge"}
        </button>
        {deleteStep === 1 && (
          <button
            type="button"
            onClick={() => {
              setDeleteStep(0);
            }}
            className="a-btn a-btn--ghost a-btn--sm"
            style={{ marginLeft: 10 }}
          >
            Annuler
          </button>
        )}
      </div>
    </div>
  );
}
