"use client";

import React, { useState, useActionState } from "react";
import Link from "next/link";
import {
  updateBadgeAction,
  deleteBadgeAction,
  type BadgeFormState,
} from "../../../_actions/badge-actions";
import type { LessonOption, PathOption } from "../../../new/_components/new-badge-form";
import { Select } from "@cyberlearn/ui";
import { keepFormInput } from "@/lib/form-input";
import {
  BADGE_CRITERION_LABELS as CRITERION_LABELS,
  BadgeCriterionFields,
  BadgeField as Field,
  extractBadgeCriterionDefaults,
} from "../../../_components/badge-criterion-fields";

interface BadgeData {
  id: string;
  refCode: string;
  name: string;
  description: string;
  iconUrl: string;
  rarity: string;
  criterionType: string;
  criterionData: unknown;
  xpReward: number;
  isActive: boolean;
  _count: { userBadges: number };
}

interface Props {
  badge: BadgeData;
  lessons: LessonOption[];
  paths: PathOption[];
}

// exactOptionalPropertyTypes: pass fieldError only when defined
function fe(v: string | undefined): { error?: string } {
  return v !== undefined ? { error: v } : {};
}

const initialState: BadgeFormState = {};

export function EditBadgeForm({ badge, lessons }: Props): React.ReactElement {
  const [state, action, isPending] = useActionState(updateBadgeAction, initialState);
  const [criterionType, setCriterionType] = useState(badge.criterionType);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const criterionDefaults = extractBadgeCriterionDefaults(badge.criterionType, badge.criterionData);
  const canDelete = badge._count.userBadges === 0;

  return (
    <>
      {state.error && (
        <p className="a-form-error" style={{ marginBottom: 24 }}>
          {state.error}
        </p>
      )}

      {/* Edit form */}
      <form action={action} onReset={keepFormInput}>
        <input type="hidden" name="id" value={badge.id} />

        <div className="admin-form-grid-2" style={{ gap: 20 }}>
          <Field label="Ref Code">
            <input
              type="text"
              value={badge.refCode}
              disabled
              className="a-input"
              style={{ fontFamily: "var(--font-mono)", opacity: 0.4, cursor: "not-allowed" }}
            />
          </Field>
          <Field label="Nom *" {...fe(state.fieldErrors?.name)}>
            <input
              name="name"
              type="text"
              required
              maxLength={100}
              defaultValue={badge.name}
              className="a-input"
            />
          </Field>
          <div style={{ gridColumn: "1 / -1" }}>
            <Field label="Description *" {...fe(state.fieldErrors?.description)}>
              <textarea
                name="description"
                required
                minLength={5}
                maxLength={500}
                rows={3}
                defaultValue={badge.description}
                className="a-textarea"
              />
            </Field>
          </div>
          <div style={{ gridColumn: "1 / -1" }}>
            <Field label="URL icône *" {...fe(state.fieldErrors?.iconUrl)}>
              <input
                name="iconUrl"
                type="url"
                required
                defaultValue={badge.iconUrl}
                className="a-input"
              />
            </Field>
          </div>
          <Field label="Rareté *" {...fe(state.fieldErrors?.rarity)}>
            <Select
              name="rarity"
              required
              defaultValue={badge.rarity}
              options={[
                { value: "COMMON", label: "Commun" },
                { value: "RARE", label: "Rare" },
                { value: "EPIC", label: "Épique" },
                { value: "LEGENDARY", label: "Légendaire" },
              ]}
            />
          </Field>
          <Field
            label="Récompense XP"
            {...(state.fieldErrors?.xpReward !== undefined && {
              error: state.fieldErrors.xpReward,
            })}
          >
            <input
              name="xpReward"
              type="number"
              min={0}
              max={10000}
              defaultValue={badge.xpReward}
              className="a-input"
            />
          </Field>
          <div style={{ gridColumn: "1 / -1" }}>
            <Field
              label="Type de condition *"
              {...(state.fieldErrors?.criterionType !== undefined && {
                error: state.fieldErrors.criterionType,
              })}
            >
              <Select
                name="criterionType"
                required
                value={criterionType}
                onChange={setCriterionType}
                options={Object.entries(CRITERION_LABELS).map(([val, label]) => ({
                  value: val,
                  label,
                }))}
              />
            </Field>
          </div>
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
                defaults={criterionType === badge.criterionType ? criterionDefaults : {}}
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
            {isPending ? "Enregistrement…" : "Enregistrer"}
          </button>
          <Link href="/badges" className="a-btn a-btn--ghost">
            Annuler
          </Link>
        </div>
      </form>

      {/* Danger zone */}
      <div
        style={{
          marginTop: 48,
          padding: "20px 24px",
          border: "1px solid var(--a-danger)",
          background: "var(--a-surface)",
        }}
      >
        <h2 className="a-section-title" style={{ color: "var(--a-danger)", marginBottom: 12 }}>
          Zone dangereuse
        </h2>
        {canDelete ? (
          confirmDelete ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <p style={{ fontSize: 13, color: "var(--a-fg-2)", margin: 0 }}>
                Confirmer la suppression ?
              </p>
              <form action={deleteBadgeAction}>
                <input type="hidden" name="id" value={badge.id} />
                <button
                  type="submit"
                  className="a-btn a-btn--danger a-btn--sm"
                  style={{ background: "var(--a-danger)", color: "var(--a-ink)" }}
                >
                  Supprimer
                </button>
              </form>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                }}
                className="a-btn a-btn--ghost a-btn--sm"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(true);
              }}
              className="a-btn a-btn--danger a-btn--sm"
            >
              Supprimer le badge
            </button>
          )
        ) : (
          <p className="a-field-hint" style={{ margin: 0 }}>
            Suppression impossible : {String(badge._count.userBadges)} utilisateur(s) ont déjà ce
            badge. Désactive-le plutôt.
          </p>
        )}
      </div>
    </>
  );
}
