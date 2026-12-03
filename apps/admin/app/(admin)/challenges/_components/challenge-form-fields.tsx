"use client";

import React from "react";
import { Select } from "@cyberlearn/ui";

export type ChallengeTypeValue = "CTF" | "PUZZLE" | "LAB" | "SCRIPT";

export interface ChallengeOption {
  id: string;
  refCode: string;
  title: string;
}

export interface ChallengeFieldDefaults {
  id?: string;
  refCode?: string;
  slug?: string;
  title?: string;
  description?: string;
  instructions?: string;
  category?: "CYBERSEC" | "DEV" | "NETWORK";
  difficulty?: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";
  xpReward?: number;
  timeLimitMin?: number;
  maxAttempts?: number;
  flag?: string | null;
  machine?: string;
  starterCode?: string | null;
  orderIndex?: number;
  prerequisiteId?: string | null;
  attachmentUrl?: string | null;
  resourceUrl?: string | null;
}

const MACHINE_PLACEHOLDER = `{
  "title": "Le serveur oublié",
  "files": {
    "logs/auth.log": "Oct  3 12:00:01 srv sshd[812]: Accepted password for admin\\n",
    ".cache/.notes.txt": "{{FLAG}}"
  }
}`;

function isChallengeType(value: string): value is ChallengeTypeValue {
  return value === "CTF" || value === "PUZZLE" || value === "LAB" || value === "SCRIPT";
}

function Field({
  label,
  name,
  error,
  children,
}: {
  label: string;
  name: string;
  error?: string | undefined;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="a-field">
      <label htmlFor={name} className="a-label">
        {label}
      </label>
      {children}
      {error !== undefined && (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: "var(--a-danger)" }}>
          {error}
        </p>
      )}
    </div>
  );
}

const SECTION_HEAD_STYLE: React.CSSProperties = {
  marginBottom: 16,
  paddingBottom: 8,
  borderBottom: "1px solid var(--a-border)",
};

export function ChallengeFormFields({
  type,
  onTypeChange,
  prerequisites,
  fieldErrors: fe,
  defaults,
}: {
  type: ChallengeTypeValue;
  onTypeChange: (next: ChallengeTypeValue) => void;
  prerequisites: ChallengeOption[];
  fieldErrors: Record<string, string | undefined>;
  defaults?: ChallengeFieldDefaults;
}): React.ReactElement {
  const isEdit = defaults?.id !== undefined;
  const filteredPrereqs =
    defaults?.id !== undefined ? prerequisites.filter((p) => p.id !== defaults.id) : prerequisites;

  return (
    <>
      <section>
        <h2 className="a-section-title" style={SECTION_HEAD_STYLE}>
          Identification
        </h2>
        <div className="a-fields-grid">
          <Field label="Code de référence *" name="refCode" error={fe.refCode}>
            <input
              id="refCode"
              name="refCode"
              required
              className="a-input"
              defaultValue={defaults?.refCode}
              placeholder="CTF-001"
            />
          </Field>
          <Field label="Slug *" name="slug" error={fe.slug}>
            <input
              id="slug"
              name="slug"
              required
              className="a-input"
              defaultValue={defaults?.slug}
              placeholder="sql-injection-bypass"
            />
          </Field>
        </div>
      </section>

      <section>
        <h2 className="a-section-title" style={SECTION_HEAD_STYLE}>
          Contenu
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Field label="Titre *" name="title" error={fe.title}>
            <input
              id="title"
              name="title"
              required
              className="a-input"
              maxLength={200}
              defaultValue={defaults?.title}
            />
          </Field>
          <Field label="Description courte *" name="description" error={fe.description}>
            <textarea
              id="description"
              name="description"
              required
              rows={3}
              maxLength={1000}
              defaultValue={defaults?.description}
              className="a-textarea"
            />
          </Field>
          <Field label="Instructions (Markdown) *" name="instructions" error={fe.instructions}>
            <textarea
              id="instructions"
              name="instructions"
              required
              rows={10}
              defaultValue={defaults?.instructions}
              className="a-textarea"
              style={{ fontFamily: "var(--font-mono)" }}
              placeholder="## Objectif&#10;&#10;Trouve le flag caché dans..."
            />
          </Field>
        </div>
      </section>

      <section>
        <h2 className="a-section-title" style={SECTION_HEAD_STYLE}>
          Classification
        </h2>
        <div className="a-fields-grid a-fields-grid--3">
          <Field label="Catégorie *" name="category" error={fe.category}>
            <Select
              name="category"
              required
              id="category"
              defaultValue={defaults?.category ?? ""}
              options={[
                { value: "CYBERSEC", label: "Cybersécurité" },
                { value: "DEV", label: "Développement" },
                { value: "NETWORK", label: "Réseau" },
              ]}
            />
          </Field>
          <Field label="Difficulté *" name="difficulty" error={fe.difficulty}>
            <Select
              name="difficulty"
              required
              id="difficulty"
              defaultValue={defaults?.difficulty ?? ""}
              options={[
                { value: "BEGINNER", label: "Débutant" },
                { value: "INTERMEDIATE", label: "Intermédiaire" },
                { value: "ADVANCED", label: "Avancé" },
                { value: "EXPERT", label: "Expert" },
              ]}
            />
          </Field>
          <Field label="Type *" name="type" error={fe.type}>
            <Select
              name="type"
              required
              value={type}
              onChange={(next) => {
                if (isChallengeType(next)) onTypeChange(next);
              }}
              id="type"
              options={[
                { value: "CTF", label: "CTF" },
                { value: "SCRIPT", label: "SCRIPT (Python)" },
                { value: "PUZZLE", label: "PUZZLE" },
                { value: "LAB", label: "LAB" },
              ]}
            />
          </Field>
        </div>
      </section>

      <section>
        <h2 className="a-section-title" style={SECTION_HEAD_STYLE}>
          Paramètres
        </h2>
        <div className="a-fields-grid a-fields-grid--4">
          <Field label="XP Récompense *" name="xpReward" error={fe.xpReward}>
            <input
              id="xpReward"
              name="xpReward"
              type="number"
              required
              min={1}
              max={10000}
              defaultValue={defaults?.xpReward ?? 300}
              className="a-input"
            />
          </Field>
          <Field label="Limite (min)" name="timeLimitMin" error={fe.timeLimitMin}>
            <input
              id="timeLimitMin"
              name="timeLimitMin"
              type="number"
              min={0}
              max={600}
              defaultValue={defaults?.timeLimitMin ?? 0}
              className="a-input"
            />
          </Field>
          <Field label="Max tentatives" name="maxAttempts" error={fe.maxAttempts}>
            <input
              id="maxAttempts"
              name="maxAttempts"
              type="number"
              min={1}
              max={100}
              defaultValue={defaults?.maxAttempts ?? 3}
              className="a-input"
            />
          </Field>
          <Field label="Ordre d'affichage" name="orderIndex" error={fe.orderIndex}>
            <input
              id="orderIndex"
              name="orderIndex"
              type="number"
              min={0}
              defaultValue={defaults?.orderIndex ?? 0}
              className="a-input"
            />
          </Field>
        </div>

        {(type === "CTF" || type === "SCRIPT") && (
          <div style={{ marginTop: 16 }}>
            <Field
              label={
                isEdit
                  ? type === "SCRIPT"
                    ? "Nouveau flag (laisser vide pour conserver l'actuel)"
                    : "Nouveau flag CTF (laisser vide pour conserver l'actuel)"
                  : type === "SCRIPT"
                    ? "Flag (attendu en sortie)"
                    : "Flag (CTF)"
              }
              name="flag"
              error={fe.flag}
            >
              <input
                id="flag"
                name="flag"
                className="a-input"
                defaultValue={isEdit ? undefined : (defaults?.flag ?? undefined)}
                placeholder={
                  isEdit
                    ? "Laisser vide pour ne pas modifier le flag"
                    : type === "SCRIPT"
                      ? "FLAG{valeur_calculee}"
                      : "CTF{le_flag_secret}"
                }
                autoComplete="off"
              />
            </Field>
          </div>
        )}

        {type === "CTF" && (
          <div style={{ marginTop: 16 }}>
            <Field label="Machine Linux (JSON, optionnelle)" name="machine" error={fe.machine}>
              <textarea
                id="machine"
                name="machine"
                rows={10}
                defaultValue={defaults?.machine}
                className="a-textarea"
                style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
                placeholder={MACHINE_PLACEHOLDER}
              />
            </Field>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--a-muted)" }}>
              Les fichiers placés dans /mnt de la machine du navigateur. Écris {"{{FLAG}}"} là où va
              le flag : chaque élève y reçoit le sien, et le champ Flag ne sert plus.
            </p>
          </div>
        )}

        {type === "SCRIPT" && (
          <div style={{ marginTop: 16 }}>
            <Field label="Code de départ (Python)" name="starterCode" error={fe.starterCode}>
              <textarea
                id="starterCode"
                name="starterCode"
                rows={8}
                defaultValue={defaults?.starterCode ?? ""}
                className="a-textarea"
                style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
                placeholder={
                  "# Déchiffre le message et trouve le flag\nciphertext = 'Uryyb Jbeyq'\n\n# Ton code ici...\nprint('FLAG{...}')"
                }
              />
            </Field>
          </div>
        )}

        <div className="a-fields-grid" style={{ marginTop: 16 }}>
          <Field label="URL de connexion / cible" name="resourceUrl" error={fe.resourceUrl}>
            <input
              id="resourceUrl"
              name="resourceUrl"
              className="a-input"
              defaultValue={defaults?.resourceUrl ?? ""}
              placeholder="http://10.0.0.1:8080 ou nc ctf.example.com 1337"
            />
          </Field>
          <Field label="URL pièce jointe" name="attachmentUrl" error={fe.attachmentUrl}>
            <input
              id="attachmentUrl"
              name="attachmentUrl"
              className="a-input"
              defaultValue={defaults?.attachmentUrl ?? ""}
              placeholder="https://cdn.example.com/challenge.zip"
            />
          </Field>
        </div>

        <div style={{ marginTop: 16 }}>
          <Field label="Prérequis (optionnel)" name="prerequisiteId" error={fe.prerequisiteId}>
            <Select
              id="prerequisiteId"
              name="prerequisiteId"
              defaultValue={defaults?.prerequisiteId ?? ""}
              options={[
                { value: "", label: "Aucun prérequis" },
                ...filteredPrereqs.map((p) => ({
                  value: p.id,
                  label: p.title,
                  hint: p.refCode,
                })),
              ]}
            />
          </Field>
        </div>
      </section>
    </>
  );
}
