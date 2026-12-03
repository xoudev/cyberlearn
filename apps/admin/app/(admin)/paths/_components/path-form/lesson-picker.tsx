"use client";

import React, { useRef, useState } from "react";
import { ModalShell } from "@cyberlearn/ui";
import {
  ACCENT,
  BORDER,
  CAT_CHIPS,
  CODE_FONT,
  DIFF_DIAMONDS,
  PathFieldLabel,
  UI_FONT,
  difficultyDiamonds,
  type AvailableLesson,
  type DragState,
} from "./types";

function LessonRow({
  lesson,
  idx,
  dragState,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  onRemove,
}: {
  lesson: AvailableLesson;
  idx: number;
  dragState: DragState;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
  onDrop: (e: React.DragEvent, id: string) => void;
  onRemove: (id: string) => void;
}): React.ReactElement {
  const isDragging = dragState.dragId === lesson.id;
  const isDropTarget =
    dragState.overId === lesson.id && dragState.dragId !== null && dragState.dragId !== lesson.id;
  const cat = CAT_CHIPS[lesson.category] ?? {
    color: "var(--a-muted)",
    border: "var(--a-border-2)",
  };

  return (
    <li
      className="a-path-lesson"
      draggable
      onDragStart={(e) => {
        onDragStart(e, lesson.id);
      }}
      onDragOver={(e) => {
        onDragOver(e, lesson.id);
      }}
      onDrop={(e) => {
        onDrop(e, lesson.id);
      }}
      onDragEnd={onDragEnd}
      style={{
        alignItems: "center",
        gap: 14,
        padding: "12px 16px 12px 8px",
        borderBottom: "1px solid var(--a-border)",
        background: isDropTarget || isDragging ? "var(--a-hover)" : "var(--a-surface)",
        outline: isDragging ? `2px solid ${ACCENT}` : isDropTarget ? `1px solid ${ACCENT}` : "none",
        outlineOffset: -1,
        boxShadow: isDragging
          ? "0 12px 32px color-mix(in srgb, var(--a-bg) 50%, transparent)"
          : "none",
        position: "relative",
        transition: "background 100ms ease",
        cursor: "grab",
        listStyle: "none",
      }}
    >
      {isDropTarget && (
        <span
          style={{
            position: "absolute",
            top: -1,
            left: 8,
            right: 8,
            height: 2,
            background: ACCENT,
          }}
        />
      )}

      <span
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: 28,
          height: 28,
          color: isDragging ? ACCENT : "var(--a-muted)",
          transition: "color 100ms ease",
        }}
      >
        <svg width={14} height={14} viewBox="0 0 16 16" fill="currentColor">
          <circle cx="6" cy="3" r="1.4" />
          <circle cx="10" cy="3" r="1.4" />
          <circle cx="6" cy="8" r="1.4" />
          <circle cx="10" cy="8" r="1.4" />
          <circle cx="6" cy="13" r="1.4" />
          <circle cx="10" cy="13" r="1.4" />
        </svg>
      </span>

      <span
        style={{
          fontFamily: CODE_FONT,
          fontWeight: 700,
          fontSize: 11,
          color: "var(--a-fg-2)",
          background: "var(--a-bg)",
          border: `1px solid ${BORDER}`,
          width: 36,
          height: 28,
          display: "grid",
          placeItems: "center",
        }}
      >
        {String(idx + 1).padStart(2, "0")}
      </span>

      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <p
          style={{
            fontFamily: UI_FONT,
            fontWeight: 600,
            fontSize: 14,
            color: "var(--a-fg)",
            margin: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {lesson.title}
        </p>
        <span
          style={{
            fontFamily: UI_FONT,
            fontSize: 12,
            color: "var(--a-muted)",
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontFamily: CODE_FONT, color: "var(--a-fg-2)" }}>{lesson.refCode}</span>
          <span style={{ color: "var(--a-muted)" }}>·</span>
          {difficultyDiamonds(lesson.difficulty)}
          <span style={{ color: "var(--a-muted)" }}>·</span>
          <span>
            <b style={{ color: "var(--a-muted)" }}>{lesson.estimatedMinutes}</b> min
          </span>
        </span>
      </div>

      <div style={{ display: "inline-flex", gap: 6, flexShrink: 0 }}>
        <span
          style={{
            fontFamily: UI_FONT,
            fontWeight: 700,
            fontSize: 11,
            padding: "3px 8px",
            border: `1px solid ${cat.border}`,
            color: cat.color,
            background: "color-mix(in srgb, var(--a-bg) 25%, transparent)",
          }}
        >
          {lesson.category === "CYBERSEC"
            ? "Cybersec"
            : lesson.category === "NETWORK"
              ? "Réseau"
              : "Dev"}
        </span>
        <span
          style={{
            fontFamily: CODE_FONT,
            fontWeight: 700,
            fontSize: 11,
            padding: "3px 8px",
            border: `1px solid ${BORDER}`,
            color: "var(--a-fg-2)",
            background: "var(--a-surface)",
          }}
        >
          +{lesson.xpReward} XP
        </span>
      </div>

      <button
        type="button"
        onClick={() => {
          onRemove(lesson.id);
        }}
        aria-label={`Retirer « ${lesson.title} »`}
        style={{
          display: "grid",
          placeItems: "center",
          width: 44,
          height: 44,
          background: "transparent",
          border: `1px solid ${BORDER}`,
          color: "var(--a-muted)",
          cursor: "pointer",
          transition: "all 150ms ease",
        }}
      >
        <svg
          width={11}
          height={11}
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M3 3L11 11M11 3L3 11" />
        </svg>
      </button>
    </li>
  );
}

export function LessonPickerModal({
  available,
  selected,
  onAdd,
  onClose,
}: {
  available: AvailableLesson[];
  selected: string[];
  onAdd: (lesson: AvailableLesson) => void;
  onClose: () => void;
}): React.ReactElement {
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const filtered = available.filter(
    (l) =>
      !selected.includes(l.id) &&
      (q === "" ||
        l.title.toLowerCase().includes(q.toLowerCase()) ||
        l.refCode.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <ModalShell
      open
      onClose={onClose}
      maxWidth={640}
      eyebrow="ADMIN · Parcours"
      title="Ajouter une leçon"
      ariaLabel="Administration : ajouter une leçon au parcours"
    >
      <div
        style={{
          width: "100%",
          background: "var(--a-surface)",
          maxHeight: "70vh",
          display: "flex",
          flexDirection: "column",
        }}
        onClick={(e) => {
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <div style={{ padding: "12px 18px", borderBottom: `1px solid ${BORDER}` }}>
          <input
            ref={searchRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
            }}
            placeholder="Rechercher…"
            aria-label="Rechercher une leçon"
            autoFocus
            className="a-input"
          />
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          {filtered.length === 0 ? (
            <div
              style={{
                padding: "24px",
                textAlign: "center",
                fontFamily: UI_FONT,
                fontSize: 12,
                color: "var(--a-muted)",
              }}
            >
              Aucune leçon disponible
            </div>
          ) : (
            filtered.map((l) => {
              const cat = CAT_CHIPS[l.category] ?? {
                color: "var(--a-muted)",
                border: "var(--a-border-2)",
              };
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    onAdd(l);
                    searchRef.current?.focus();
                  }}
                  style={{
                    width: "100%",
                    background: "none",
                    border: 0,
                    borderBottom: "1px solid var(--a-border)",
                    minHeight: 44,
                    padding: "12px 18px",
                    cursor: "pointer",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    transition: "background 100ms ease",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p
                      style={{
                        fontFamily: UI_FONT,
                        fontWeight: 600,
                        fontSize: 13,
                        color: "var(--a-fg)",
                        margin: "0 0 3px",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {l.title}
                    </p>
                    <span style={{ fontFamily: UI_FONT, fontSize: 12, color: "var(--a-muted)" }}>
                      <span style={{ fontFamily: CODE_FONT }}>{l.refCode}</span> ·{" "}
                      {l.estimatedMinutes} min · +{l.xpReward} XP
                    </span>
                  </div>
                  <span
                    style={{
                      fontFamily: UI_FONT,
                      fontSize: 11,
                      padding: "2px 8px",
                      border: `1px solid ${cat.border}`,
                      color: cat.color,
                      flexShrink: 0,
                    }}
                  >
                    {l.category === "CYBERSEC"
                      ? "Cybersec"
                      : l.category === "NETWORK"
                        ? "Réseau"
                        : "Dev"}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </ModalShell>
  );
}

export function PathLessonsSection({
  lessons,
  totals,
  dragState,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onRemove,
  onOpenPicker,
}: {
  lessons: AvailableLesson[];
  totals: { count: number; dur: number; xp: number };
  dragState: DragState;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDrop: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
  onRemove: (id: string) => void;
  onOpenPicker: () => void;
}): React.ReactElement {
  const avgDiff = lessons.length
    ? (
        lessons.reduce((s, l) => s + (DIFF_DIAMONDS[l.difficulty] ?? 1), 0) / lessons.length
      ).toFixed(1)
    : "-";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <PathFieldLabel hint="glisse pour réordonner">Leçons du parcours</PathFieldLabel>
      <div style={{ border: `1px solid ${BORDER}`, background: "var(--a-surface)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            borderBottom: `1px solid ${BORDER}`,
            background: "var(--a-bg)",
          }}
        >
          <h3 className="a-section-title">
            <b>{lessons.length}</b> leçons · ordre actuel
          </h3>
          <span style={{ fontFamily: UI_FONT, fontSize: 12, color: "var(--a-muted)" }}>
            <b>{(totals.dur / 60).toFixed(1)} h</b> total · <b>{totals.xp}</b> XP cumulés
          </span>
        </div>

        {lessons.length === 0 ? (
          <div
            style={{
              padding: "24px",
              textAlign: "center",
              fontFamily: UI_FONT,
              fontSize: 12,
              color: "var(--a-muted)",
            }}
          >
            Aucune leçon ajoutée · clique sur &quot;Ajouter une leçon&quot; pour commencer
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {lessons.map((l, i) => (
              <LessonRow
                key={l.id}
                lesson={l}
                idx={i}
                dragState={dragState}
                onDragStart={onDragStart}
                onDragOver={onDragOver}
                onDrop={onDrop}
                onDragEnd={onDragEnd}
                onRemove={onRemove}
              />
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={onOpenPicker}
          className="pe-add"
          style={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            minHeight: 44,
            padding: 14,
            background: "transparent",
            border: 0,
            borderTop: `1px solid ${BORDER}`,
            fontFamily: UI_FONT,
            fontWeight: 600,
            fontSize: 13,
            color: "var(--a-fg-2)",
            cursor: "pointer",
            transition: "all 150ms ease",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: "grid",
              placeItems: "center",
              width: 18,
              height: 18,
              border: "1px solid currentColor",
            }}
          >
            <svg
              width={10}
              height={10}
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
            >
              <path d="M7 2V12M2 7H12" />
            </svg>
          </span>
          Ajouter une leçon
        </button>

        <div
          className="a-path-totals"
          style={{
            background: "var(--a-bg)",
            borderTop: `1px solid ${BORDER}`,
            fontFamily: UI_FONT,
            fontSize: 12,
          }}
        >
          {[
            { lbl: "Leçons", val: String(totals.count).padStart(2, "0") },
            { lbl: "Durée totale", val: `${(totals.dur / 60).toFixed(1)} h` },
            { lbl: "XP cumulés", val: `+${String(totals.xp)}` },
            { lbl: "Difficulté moy.", val: `${avgDiff} / 4` },
          ].map((cell, i) => (
            <div
              key={cell.lbl}
              style={{
                padding: "11px 16px",
                display: "flex",
                flexDirection: "column",
                gap: 3,
                borderRight: i < 3 ? "1px solid var(--a-border-2)" : "none",
              }}
            >
              <span className="a-meta-label">{cell.lbl}</span>
              <span
                style={{
                  fontFamily: CODE_FONT,
                  fontWeight: 700,
                  fontSize: 14,
                  color: "var(--a-fg)",
                }}
              >
                {cell.val}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
