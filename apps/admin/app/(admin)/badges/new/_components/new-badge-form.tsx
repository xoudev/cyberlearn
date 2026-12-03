"use client";

import React, { useState, useActionState } from "react";
import Link from "next/link";
import { createBadgeAction, type CreateBadgeState } from "../../_actions/badge-actions";
import { Select } from "@cyberlearn/ui";
import { keepFormInput } from "@/lib/form-input";
import {
  BADGE_CRITERION_LABELS as CRITERION_LABELS,
  BadgeCriterionFields,
  BadgeField as Field,
  type LessonOption,
  type PathOption,
} from "../../_components/badge-criterion-fields";

export type { LessonOption, PathOption };

interface Props {
  lessons: LessonOption[];
  paths: PathOption[];
}

const initialState: CreateBadgeState = {};

export function NewBadgeForm({ lessons }: Props): React.ReactElement {
  const [state, action, isPending] = useActionState(createBadgeAction, initialState);
  const [criterionType, setCriterionType] = useState("");

  return (
    <>
      {state.error && (
        <p className="a-form-error" style={{ marginBottom: 24 }}>
          {state.error}
        </p>
      )}

      <form action={action} onReset={keepFormInput}>
        <div className="admin-form-grid-2" style={{ gap: 20 }}>
          {/* ── Identity ── */}
          <Field label="Ref Code *" error={state.fieldErrors?.refCode}>
            <input
              name="refCode"
              type="text"
              required
              placeholder="CL-BDG-042"
              className="a-input"
            />
          </Field>
          <Field label="Nom *" error={state.fieldErrors?.name}>
            <input
              name="name"
              type="text"
              required
              maxLength={100}
              placeholder="Premier pas"
              className="a-input"
            />
          </Field>
          <div style={{ gridColumn: "1 / -1" }}>
            <Field label="Description *" error={state.fieldErrors?.description}>
              <textarea
                name="description"
                required
                minLength={5}
                maxLength={500}
                rows={3}
                placeholder="Description visible par l'utilisateur…"
                className="a-textarea"
              />
            </Field>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <Field label="URL icône *" error={state.fieldErrors?.iconUrl}>
              <input
                name="iconUrl"
                type="url"
                required
                placeholder="https://…/badge.svg"
                className="a-input"
              />
            </Field>
          </div>

          {/* ── Rarity ── */}
          <Field label="Rareté *" error={state.fieldErrors?.rarity}>
            <Select
              placeholder="Choisir…"
              name="rarity"
              required
              defaultValue=""
              options={[
                { value: "COMMON", label: "Commun" },
                { value: "RARE", label: "Rare" },
                { value: "EPIC", label: "Épique" },
                { value: "LEGENDARY", label: "Légendaire" },
              ]}
            />
          </Field>

          {/* ── XP Reward ── */}
          <Field label="Récompense XP" error={state.fieldErrors?.xpReward}>
            <input
              name="xpReward"
              type="number"
              min={0}
              max={10000}
              defaultValue="0"
              className="a-input"
            />
          </Field>

          {/* ── Criterion type ── */}
          <div style={{ gridColumn: "1 / -1" }}>
            <Field label="Type de condition *" error={state.fieldErrors?.criterionType}>
              <Select
                name="criterionType"
                required
                value={criterionType}
                onChange={setCriterionType}
                placeholder="Choisir…"
                options={Object.entries(CRITERION_LABELS).map(([val, label]) => ({
                  value: val,
                  label,
                }))}
              />
            </Field>
          </div>

          {/* ── Criterion-specific fields ── */}
          {criterionType && (
            <div
              style={{
                gridColumn: "1 / -1",
                background: "var(--a-surface)",
                border: "1px solid var(--a-border)",
                borderLeft: "3px solid var(--a-border-2)",
                padding: "18px 20px",
              }}
            >
              <h2 className="a-section-title" style={{ marginBottom: 14 }}>
                Paramètres de la condition
              </h2>
              <BadgeCriterionFields
                type={criterionType}
                lessons={lessons}
                criterionError={state.fieldErrors?.criterion}
              />
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 12, marginTop: 28 }}>
          <button
            type="submit"
            disabled={isPending}
            className="a-btn a-btn--primary"
            style={{
              cursor: isPending ? "not-allowed" : "pointer",
              opacity: isPending ? 0.6 : 1,
            }}
          >
            {isPending ? "Création…" : "Créer le badge"}
          </button>
          <Link href="/badges" className="a-btn a-btn--ghost">
            Annuler
          </Link>
        </div>
      </form>
    </>
  );
}
