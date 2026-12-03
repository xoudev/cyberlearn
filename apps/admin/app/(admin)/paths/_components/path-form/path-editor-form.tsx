"use client";

import React, { useActionState, useState } from "react";
import Link from "next/link";
import { Select } from "@cyberlearn/ui";
import { useUnsavedChangesGuard } from "@cyberlearn/ui/lesson-studio";
import { CoverUploadField } from "@/app/(admin)/lessons/_components/cover-upload-field";
import { CONTENT_STATUS_OPTIONS } from "@/app/(admin)/_components/content-status";
import { Tag } from "@/app/(admin)/_components/admin-ui";
import { keepFormInput } from "@/lib/form-input";
import { LessonPickerModal, PathLessonsSection } from "./lesson-picker";
import {
  BASE_INPUT,
  BORDER,
  CODE_FONT,
  PathFieldErr,
  PathFieldHelp,
  PathFieldLabel,
  SITE_HOST,
  UI_FONT,
  slugifyPathTitle,
  type AvailableLesson,
  type DragState,
  type PathData,
  type PathFormState,
} from "./types";

type PathEditorProps =
  | {
      mode: "create";
      action: (prevState: PathFormState, formData: FormData) => Promise<PathFormState>;
      availableLessons: AvailableLesson[];
      nextRefCode: string;
    }
  | {
      mode: "edit";
      action: (prevState: PathFormState, formData: FormData) => Promise<PathFormState>;
      path: PathData;
      coverPreview: string | null;
      currentLessons: AvailableLesson[];
      availableLessons: AvailableLesson[];
    };

const INITIAL_STATE: PathFormState = {};

export function PathEditorForm(props: PathEditorProps): React.JSX.Element {
  const isCreate = props.mode === "create";
  const initialLessons = isCreate ? [] : props.currentLessons;
  const [state, action, isPending] = useActionState(props.action, INITIAL_STATE);
  const [lessons, setLessons] = useState<AvailableLesson[]>(initialLessons);
  const [dragState, setDragState] = useState<DragState>({ dragId: null, overId: null });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [title, setTitle] = useState(isCreate ? "" : props.path.title);
  const [slug, setSlug] = useState(isCreate ? "" : props.path.slug);
  const [slugTouched, setSlugTouched] = useState(!isCreate);
  const [dirty, setDirty] = useState(false);

  useUnsavedChangesGuard(
    dirty && !isPending,
    "Des modifications du parcours ne sont pas enregistrées. Quitter cette page ?",
  );

  const markDirty = (): void => {
    setDirty(true);
  };
  const clearDirty = (): void => {
    setDirty(false);
  };

  const onDragStart = (e: React.DragEvent, id: string): void => {
    e.dataTransfer.effectAllowed = "move";
    setDragState({ dragId: id, overId: id });
  };
  const onDragOver = (e: React.DragEvent, id: string): void => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragState.overId !== id) setDragState((s) => ({ ...s, overId: id }));
  };
  const onDrop = (e: React.DragEvent, dropId: string): void => {
    e.preventDefault();
    const { dragId } = dragState;
    if (!dragId || dragId === dropId) {
      setDragState({ dragId: null, overId: null });
      return;
    }
    setLessons((arr) => {
      const next = [...arr];
      const fromIdx = next.findIndex((l) => l.id === dragId);
      const toIdx = next.findIndex((l) => l.id === dropId);
      const [moved] = next.splice(fromIdx, 1);
      if (moved) next.splice(toIdx, 0, moved);
      return next;
    });
    setDirty(true);
    setDragState({ dragId: null, overId: null });
  };
  const onDragEnd = (): void => {
    setDragState({ dragId: null, overId: null });
  };
  const onRemove = (id: string): void => {
    setLessons((arr) => arr.filter((l) => l.id !== id));
    setDirty(true);
  };
  const onAdd = (lesson: AvailableLesson): void => {
    setLessons((arr) => (arr.some((l) => l.id === lesson.id) ? arr : [...arr, lesson]));
    setDirty(true);
  };

  const totals = lessons.reduce(
    (acc, l) => ({
      count: acc.count + 1,
      dur: acc.dur + l.estimatedMinutes,
      xp: acc.xp + l.xpReward,
    }),
    { count: 0, dur: 0, xp: 0 },
  );

  return (
    <>
      {pickerOpen && (
        <LessonPickerModal
          available={props.availableLessons}
          selected={lessons.map((l) => l.id)}
          onAdd={onAdd}
          onClose={() => {
            setPickerOpen(false);
          }}
        />
      )}

      {isCreate && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 14,
            marginBottom: 28,
            padding: "12px 16px",
            background: "var(--a-surface)",
            border: "1px solid var(--a-border)",
            borderLeft: "3px solid var(--a-border-2)",
          }}
        >
          <span
            aria-disabled="true"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 44,
              padding: "0 16px",
              fontFamily: UI_FONT,
              fontSize: 12,
              fontWeight: 600,
              color: "var(--a-muted)",
              background: "transparent",
              border: "1px solid var(--a-border)",
              cursor: "not-allowed",
            }}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3.5" y="7" width="9" height="6.5" rx="1" />
              <path d="M5.2 7 V5 C5.2 3.4 6.4 2.2 8 2.2 C9.6 2.2 10.8 3.4 10.8 5 V7" />
            </svg>
            Gérer le quiz final
          </span>
          <span style={{ fontFamily: UI_FONT, fontSize: 12, color: "var(--a-muted)" }}>
            Enregistre le parcours d&apos;abord pour gérer le quiz final.
          </span>
        </div>
      )}

      {state.error && (
        <p className="a-form-error" role="alert" style={{ marginBottom: 24 }}>
          {state.error}
        </p>
      )}

      <form
        action={action}
        onReset={keepFormInput}
        onChange={markDirty}
        onSubmit={clearDirty}
        style={{ display: "grid", gap: 22 }}
      >
        <input type="hidden" name="lessonIds" value={JSON.stringify(lessons.map((l) => l.id))} />

        <div className="admin-form-grid-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <PathFieldLabel
              htmlFor="admin-editor-refCode"
              req
              hint={isCreate ? "Auto-généré" : "Doit être unique"}
            >
              Ref code
            </PathFieldLabel>
            <input
              id="admin-editor-refCode"
              name="refCode"
              type="text"
              required
              defaultValue={isCreate ? props.nextRefCode : props.path.refCode}
              placeholder="CL-PATH-001-V01"
              className="le-input"
              style={BASE_INPUT}
            />
            <PathFieldHelp>
              Format :{" "}
              <b style={{ fontFamily: CODE_FONT, color: "var(--a-fg-2)" }}>
                CL-PATH-{"{NNN}"}-V{"{NN}"}
              </b>{" "}
              · doit être unique
            </PathFieldHelp>
            <PathFieldErr msg={state.fieldErrors?.refCode} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <PathFieldLabel htmlFor="admin-editor-slug" req hint="Utilisé dans l’URL">
              Slug
            </PathFieldLabel>
            <div
              className="le-prefix"
              style={{
                position: "relative",
                display: "flex",
                alignItems: "stretch",
                background: "var(--a-surface)",
                border: `1px solid ${BORDER}`,
                transition: "all 150ms ease",
              }}
            >
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 36,
                  fontFamily: UI_FONT,
                  fontSize: 13,
                  color: "var(--a-muted)",
                  borderRight: `1px solid ${BORDER}`,
                  background: "var(--a-bg)",
                }}
              >
                /
              </span>
              <input
                id="admin-editor-slug"
                name="slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                  setSlugTouched(true);
                }}
                placeholder="nom-du-parcours"
                className="le-input"
                style={{ ...BASE_INPUT, border: 0, background: "transparent", flex: 1 }}
              />
            </div>
            <PathFieldHelp>
              {SITE_HOST}/paths/
              <b style={{ fontFamily: CODE_FONT, color: "var(--a-fg-2)" }}>{slug || "ton-slug"}</b>
            </PathFieldHelp>
            <PathFieldErr msg={state.fieldErrors?.slug} />
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <PathFieldLabel htmlFor="admin-editor-title" req hint="3–200 caractères">
            Titre
          </PathFieldLabel>
          <input
            id="admin-editor-title"
            name="title"
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => {
              const v = e.target.value;
              setTitle(v);
              if (!slugTouched) setSlug(slugifyPathTitle(v));
            }}
            placeholder="Titre du parcours"
            className="le-input"
            style={{ ...BASE_INPUT, fontSize: 15, padding: "14px 16px" }}
          />
          <PathFieldErr msg={state.fieldErrors?.title} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <PathFieldLabel
            htmlFor="admin-editor-description"
            req
            hint="10–1000 caractères · affichée sur la page parcours"
          >
            Description
          </PathFieldLabel>
          <textarea
            id="admin-editor-description"
            name="description"
            required
            minLength={10}
            maxLength={1000}
            rows={5}
            defaultValue={isCreate ? "" : props.path.description}
            placeholder="Description complète du parcours…"
            className="le-textarea"
            style={{ ...BASE_INPUT, resize: "vertical", minHeight: 120, lineHeight: 1.55 }}
          />
          <PathFieldErr msg={state.fieldErrors?.description} />
        </div>

        <div className="admin-form-grid-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <PathFieldLabel htmlFor="admin-editor-track" req>
              Type de parcours
            </PathFieldLabel>
            <div style={{ position: "relative" }}>
              <Select
                id="admin-editor-track"
                name="track"
                required
                defaultValue={isCreate ? "SKILL" : props.path.track}
                options={[
                  { value: "SKILL", label: "Compétence : un langage, un outil, un socle" },
                  { value: "CAREER", label: "Métier : un rôle complet" },
                ]}
              />
            </div>
            <PathFieldErr msg={state.fieldErrors?.track} />
          </div>
        </div>

        <div className="admin-form-grid-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <PathFieldLabel htmlFor="admin-editor-category" req>
              Catégorie
            </PathFieldLabel>
            <div style={{ position: "relative" }}>
              <Select
                placeholder="Choisir…"
                id="admin-editor-category"
                name="category"
                required
                defaultValue={isCreate ? "" : props.path.category}
                options={[
                  { value: "DEV", label: "Développement" },
                  { value: "CYBERSEC", label: "Cybersécurité" },
                  { value: "NETWORK", label: "Réseau" },
                ]}
              />
            </div>
            <PathFieldErr msg={state.fieldErrors?.category} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <PathFieldLabel htmlFor="admin-editor-difficulty" req>
              Difficulté
            </PathFieldLabel>
            <div style={{ position: "relative" }}>
              <Select
                placeholder="Choisir…"
                id="admin-editor-difficulty"
                name="difficulty"
                required
                defaultValue={isCreate ? "" : props.path.difficulty}
                options={[
                  { value: "BEGINNER", label: "◆ ◇ ◇ ◇ Débutant" },
                  { value: "INTERMEDIATE", label: "◆ ◆ ◇ ◇ Intermédiaire" },
                  { value: "ADVANCED", label: "◆ ◆ ◆ ◇ Avancé" },
                  { value: "EXPERT", label: "◆ ◆ ◆ ◆ Expert" },
                ]}
              />
            </div>
            <PathFieldErr msg={state.fieldErrors?.difficulty} />
          </div>
        </div>

        <div className="admin-form-grid-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <PathFieldLabel htmlFor="admin-editor-estimatedHours" req>
              Durée estimée (heures)
            </PathFieldLabel>
            <div
              className="le-num"
              style={{
                position: "relative",
                display: "flex",
                alignItems: "stretch",
                background: "var(--a-surface)",
                border: `1px solid ${BORDER}`,
                transition: "all 150ms ease",
              }}
            >
              <input
                id="admin-editor-estimatedHours"
                name="estimatedHours"
                type="number"
                required
                min={1}
                max={500}
                defaultValue={
                  isCreate ? Math.max(1, Math.round(totals.dur / 60)) : props.path.estimatedHours
                }
                className="le-input"
                style={{ ...BASE_INPUT, border: 0, background: "transparent", flex: 1 }}
              />
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  padding: "0 14px",
                  fontFamily: UI_FONT,
                  fontSize: 12,
                  color: "var(--a-muted)",
                  borderLeft: `1px solid ${BORDER}`,
                  background: "var(--a-bg)",
                  whiteSpace: "nowrap",
                }}
              >
                h
              </span>
            </div>
            <PathFieldHelp>
              Calculée auto depuis les leçons :{" "}
              <b style={{ fontFamily: CODE_FONT, color: "var(--a-fg-2)" }}>
                {(totals.dur / 60).toFixed(1)} h
              </b>
              {isCreate ? " · ajuste pour pauses" : null}
            </PathFieldHelp>
          </div>
          {!isCreate && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <PathFieldLabel htmlFor="admin-editor-status" req>
                Statut
              </PathFieldLabel>
              <div style={{ position: "relative" }}>
                <Select
                  id="admin-editor-status"
                  name="status"
                  required
                  defaultValue={props.path.status}
                  options={CONTENT_STATUS_OPTIONS}
                />
              </div>
              <PathFieldHelp>
                <span style={{ color: "var(--a-success)" }}>Publié</span> : visible par les
                apprenants · <span style={{ color: "var(--a-danger)" }}>Archivé</span> : caché,
                supprimable
              </PathFieldHelp>
              <PathFieldErr msg={state.fieldErrors?.status} />
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <PathFieldLabel hint="1280×720 · bucket privé">Image de couverture</PathFieldLabel>
          <CoverUploadField
            initialMarker={
              isCreate || props.path.coverImageUrl === "" ? null : props.path.coverImageUrl
            }
            initialPreview={isCreate ? null : props.coverPreview}
          />
          <PathFieldHelp>
            Sans image envoyée, le site montre l&apos;illustration du parcours, ou celle de sa
            catégorie.
          </PathFieldHelp>
        </div>

        {isCreate && (
          <label
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 14,
              padding: "16px 18px",
              background: "var(--a-surface)",
              border: `1px solid ${BORDER}`,
              cursor: "pointer",
            }}
          >
            <input
              name="publishNow"
              type="checkbox"
              value="true"
              style={{
                width: 18,
                height: 18,
                accentColor: "var(--a-accent)",
                cursor: "pointer",
                marginTop: 1,
              }}
            />
            <div>
              <div
                style={{
                  fontFamily: UI_FONT,
                  fontWeight: 700,
                  fontSize: 13,
                  color: "var(--a-fg)",
                  marginBottom: 4,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                Publier immédiatement
                <Tag tone="success">live</Tag>
              </div>
              <p
                style={{
                  fontFamily: UI_FONT,
                  fontSize: 12.5,
                  color: "var(--a-muted)",
                  lineHeight: 1.5,
                  margin: 0,
                }}
              >
                Le parcours sera visible par tous les apprenants dès sa création. Sinon il reste en
                brouillon.
              </p>
            </div>
          </label>
        )}

        <PathLessonsSection
          lessons={lessons}
          totals={totals}
          dragState={dragState}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onDragEnd={onDragEnd}
          onRemove={onRemove}
          onOpenPicker={() => {
            setPickerOpen(true);
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            paddingTop: 24,
            borderTop: "1px solid var(--a-border-2)",
            flexWrap: "wrap",
            justifyContent: "flex-end",
          }}
        >
          <Link href="/paths" className="a-btn a-btn--ghost">
            Annuler
          </Link>
          <button
            type="submit"
            disabled={isPending}
            className="a-btn a-btn--primary"
            style={{
              cursor: isPending ? "not-allowed" : "pointer",
              opacity: isPending ? 0.6 : 1,
            }}
          >
            {isCreate
              ? isPending
                ? "Création…"
                : "Créer le parcours"
              : isPending
                ? "Sauvegarde…"
                : "Sauvegarder les modifications"}
          </button>
        </div>
      </form>
    </>
  );
}
