"use client";

import React from "react";
import { Select } from "@cyberlearn/ui";
import {
  ACTIVITY_CRITERION_LABELS,
  ActivityCriterionFields,
  activityCriterionDefaults,
  isActivityCriterion,
} from "./activity-criterion-fields";

export interface LessonOption {
  id: string;
  title: string;
  slug: string;
  category: string;
}

export interface PathOption {
  id: string;
  title: string;
  slug: string;
}

export const BADGE_CRITERION_LABELS: Record<string, string> = {
  LESSON_COMPLETED: "Leçons complétées (N total)",
  PATH_COMPLETED: "Parcours complété",
  XP_THRESHOLD: "Seuil XP atteint",
  STREAK_DAYS: "Jours de streak consécutifs",
  CATEGORY_MASTERY: "Maîtrise d'une catégorie",
  LESSON_SPECIFIC: "Leçon spécifique complétée",
  PERFECT_QUIZ: "Quiz parfaits (N scores de 100 %)",
  CUSTOM: "Personnalisé (événement)",
  ...ACTIVITY_CRITERION_LABELS,
};

const CATEGORY_OPTIONS = ["DEV", "CYBERSEC", "NETWORK", "CLOUD", "OSINT"] as const;

export function BadgeField({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="a-field">
      <label className="a-label">{label}</label>
      {hint && (
        <p className="a-field-hint" style={{ margin: 0 }}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: "var(--a-danger)" }}>
          {error}
        </p>
      )}
    </div>
  );
}

export function extractBadgeCriterionDefaults(
  type: string,
  data: unknown,
): Record<string, string | boolean> {
  if (isActivityCriterion(type)) return activityCriterionDefaults(type, data);
  if (typeof data !== "object" || data === null) return {};
  // Narrowed to non-null object above; individual keys are checked with typeof below.
  const d = data as Record<string, unknown>;
  switch (type) {
    case "LESSON_COMPLETED":
    case "PATH_COMPLETED":
      return {
        criterion_count: String(typeof d.count === "number" ? d.count : 1),
        criterion_withCertificate: d.withCertificate === true,
      };
    case "XP_THRESHOLD":
      return { criterion_threshold: String(typeof d.threshold === "number" ? d.threshold : 0) };
    case "STREAK_DAYS":
      return { criterion_days: String(typeof d.days === "number" ? d.days : 1) };
    case "CATEGORY_MASTERY":
      return {
        criterion_category: typeof d.category === "string" ? d.category : "",
        criterion_count: String(typeof d.count === "number" ? d.count : 1),
      };
    case "LESSON_SPECIFIC":
      return { criterion_lessonId: typeof d.lessonId === "string" ? d.lessonId : "" };
    case "PERFECT_QUIZ":
      return { criterion_count: String(typeof d.count === "number" ? d.count : 1) };
    case "CUSTOM":
      return { criterion_event: typeof d.event === "string" ? d.event : "" };
    default:
      return {};
  }
}

function strDefault(
  defaults: Readonly<Record<string, string | boolean>> | undefined,
  key: string,
  fallback?: string,
): string | undefined {
  const val = defaults?.[key];
  return typeof val === "string" ? val : fallback;
}

export function BadgeCriterionFields({
  type,
  lessons,
  defaults,
  criterionError,
}: {
  type: string;
  lessons: LessonOption[];
  defaults?: Readonly<Record<string, string | boolean>>;
  criterionError?: string | undefined;
}): React.ReactElement | null {
  if (type === "") return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {criterionError && (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: "var(--a-danger)" }}>
          {criterionError}
        </p>
      )}

      {type === "LESSON_COMPLETED" && (
        <BadgeField
          label="Nombre de leçons *"
          hint="L'utilisateur doit avoir complété N leçons au total."
        >
          <input
            name="criterion_count"
            type="number"
            min={1}
            max={9999}
            required
            defaultValue={strDefault(defaults, "criterion_count")}
            className="a-input"
            placeholder="10"
          />
        </BadgeField>
      )}

      {type === "PATH_COMPLETED" && (
        <>
          <BadgeField label="Condition">
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                minHeight: 44,
                cursor: "pointer",
              }}
            >
              <input
                name="criterion_withCertificate"
                type="checkbox"
                value="1"
                defaultChecked={defaults?.criterion_withCertificate === true}
                style={{ accentColor: "var(--a-accent)", width: 18, height: 18 }}
              />
              <span
                style={{ fontFamily: "var(--font-sans)", fontSize: 12, color: "var(--a-fg-2)" }}
              >
                Obtenir un certificat (peu importe le parcours)
              </span>
            </label>
          </BadgeField>
          <BadgeField
            label="Ou : nombre de parcours *"
            hint="Si la case ci-dessus est cochée, ce champ est ignoré."
          >
            <input
              name="criterion_count"
              type="number"
              min={1}
              max={999}
              defaultValue={strDefault(defaults, "criterion_count", "1")}
              className="a-input"
            />
          </BadgeField>
        </>
      )}

      {type === "XP_THRESHOLD" && (
        <BadgeField
          label="Seuil XP *"
          hint="L'utilisateur doit avoir accumulé au moins N XP au total."
        >
          <input
            name="criterion_threshold"
            type="number"
            min={1}
            max={1000000}
            required
            defaultValue={strDefault(defaults, "criterion_threshold")}
            className="a-input"
            placeholder="1000"
          />
        </BadgeField>
      )}

      {type === "STREAK_DAYS" && (
        <BadgeField
          label="Nombre de jours *"
          hint="L'utilisateur doit maintenir un streak de N jours consécutifs."
        >
          <input
            name="criterion_days"
            type="number"
            min={1}
            max={365}
            required
            defaultValue={strDefault(defaults, "criterion_days")}
            className="a-input"
            placeholder="7"
          />
        </BadgeField>
      )}

      {type === "CATEGORY_MASTERY" && (
        <>
          <BadgeField label="Catégorie *">
            <Select
              name="criterion_category"
              required
              defaultValue={strDefault(defaults, "criterion_category", "") ?? ""}
              placeholder="Choisir…"
              options={CATEGORY_OPTIONS.map((cat) => ({ value: cat, label: cat }))}
            />
          </BadgeField>
          <BadgeField
            label="Nombre de leçons *"
            hint="L'utilisateur doit avoir complété N leçons dans cette catégorie."
          >
            <input
              name="criterion_count"
              type="number"
              min={1}
              max={9999}
              required
              defaultValue={strDefault(defaults, "criterion_count")}
              className="a-input"
              placeholder="5"
            />
          </BadgeField>
        </>
      )}

      {type === "LESSON_SPECIFIC" && (
        <BadgeField
          label="Leçon *"
          hint={
            lessons.length === 0
              ? "Aucune leçon publiée disponible."
              : `${String(lessons.length)} leçon(s) publiée(s)`
          }
        >
          {lessons.length > 0 ? (
            <Select
              name="criterion_lessonId"
              required
              defaultValue={strDefault(defaults, "criterion_lessonId", "") ?? ""}
              placeholder="Choisir une leçon…"
              options={lessons.map((l) => ({
                value: l.id,
                label: l.title,
                hint: l.category,
              }))}
            />
          ) : (
            <input
              name="criterion_lessonId"
              type="text"
              required
              defaultValue={strDefault(defaults, "criterion_lessonId")}
              placeholder="UUID de la leçon"
              className="a-input"
            />
          )}
        </BadgeField>
      )}

      {type === "PERFECT_QUIZ" && (
        <BadgeField
          label="Nombre de quiz parfaits *"
          hint="L'utilisateur doit obtenir N scores de 100 % aux quiz de parcours."
        >
          <input
            name="criterion_count"
            type="number"
            min={1}
            max={999}
            required
            defaultValue={strDefault(defaults, "criterion_count", "1")}
            className="a-input"
          />
        </BadgeField>
      )}

      {type === "CUSTOM" && (
        <BadgeField
          label="Événement *"
          hint="Attribué quand l'événement se produit. Supporté : placement_test_passed (au moins une catégorie maîtrisée au test de positionnement)."
        >
          <input
            name="criterion_event"
            type="text"
            required
            maxLength={100}
            defaultValue={strDefault(defaults, "criterion_event")}
            placeholder="placement_test_passed"
            className="a-input"
          />
        </BadgeField>
      )}

      <ActivityCriterionFields type={type} {...(defaults !== undefined ? { defaults } : {})} />
    </div>
  );
}
