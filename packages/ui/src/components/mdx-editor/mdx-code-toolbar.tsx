"use client";

import type React from "react";
import { useState } from "react";
import { SANDBOX_DEFAULTS } from "./mdx-authoring-guide";
import { Sep, TBtn, TOOL_SELECT } from "./mdx-editor-chrome";

export function MdxCodeToolbar({
  wrap,
  toggleLinePrefix,
  insertAt,
}: {
  wrap: (before: string, after: string, placeholder?: string) => void;
  toggleLinePrefix: (prefix: string) => void;
  insertAt: (text: string) => void;
}): React.ReactElement {
  const [codeLang, setCodeLang] = useState("bash");
  const [calloutType, setCalloutType] = useState<"info" | "warning" | "danger" | "success">("info");
  const [sandboxLang, setSandboxLang] = useState<"python" | "javascript" | "c" | "asm">("python");
  const [terminalShell, setTerminalShell] = useState<"bash" | "powershell">("bash");

  return (
    <>
      <TBtn
        label={<b>B</b>}
        title="Gras"
        onClick={() => {
          wrap("**", "**");
        }}
        mono
      />
      <TBtn
        label={<i>I</i>}
        title="Italique"
        onClick={() => {
          wrap("*", "*");
        }}
      />
      <TBtn
        label="`"
        title="Code inline"
        onClick={() => {
          wrap("`", "`", "code");
        }}
        mono
      />

      <Sep />

      <TBtn
        label="H2"
        title="Titre H2"
        onClick={() => {
          toggleLinePrefix("## ");
        }}
        mono
      />
      <TBtn
        label="H3"
        title="Titre H3"
        onClick={() => {
          toggleLinePrefix("### ");
        }}
        mono
      />

      <Sep />

      <TBtn
        label={
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <line x1="4" y1="3" x2="11" y2="3" />
            <line x1="4" y1="6" x2="11" y2="6" />
            <line x1="4" y1="9" x2="11" y2="9" />
            <circle cx="1.5" cy="3" r="0.8" fill="currentColor" stroke="none" />
            <circle cx="1.5" cy="6" r="0.8" fill="currentColor" stroke="none" />
            <circle cx="1.5" cy="9" r="0.8" fill="currentColor" stroke="none" />
          </svg>
        }
        title="Liste à puces"
        onClick={() => {
          toggleLinePrefix("- ");
        }}
      />

      <Sep />

      <TBtn
        label={
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
          >
            <path d="M4.5 7.5 L7.5 4.5" />
            <path d="M3 9 L2 10" />
            <path d="M5.5 2.5 L7 1 A2.12 2.12 0 0 1 10 4.5 L8 6.5" />
            <path d="M6.5 9.5 L4.5 11 A2.12 2.12 0 0 1 1 7.5 L3 5.5" />
          </svg>
        }
        title="Lien"
        onClick={() => {
          insertAt("[texte](url)");
        }}
      />

      <TBtn
        label={
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
          >
            <rect x="1" y="2" width="10" height="8" rx="1" />
            <circle cx="4" cy="5" r="1" />
            <path d="M1 9 L3.5 6.5 L5.5 8.5 L7.5 6 L11 9" />
          </svg>
        }
        title="Image"
        onClick={() => {
          insertAt("![description](https://url-image.jpg)\n");
        }}
      />

      <Sep />

      <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
        <TBtn
          label={
            <svg
              width="13"
              height="12"
              viewBox="0 0 13 12"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3,4 1,6 3,8" />
              <polyline points="10,4 12,6 10,8" />
              <line x1="5" y1="9" x2="8" y2="3" />
            </svg>
          }
          title="Bloc de code"
          onClick={() => {
            insertAt(`\`\`\`${codeLang}\n// code ici\n\`\`\`\n`);
          }}
        />
        <select
          aria-label="Langage du bloc de code"
          value={codeLang}
          onChange={(e) => {
            setCodeLang(e.target.value);
          }}
          style={TOOL_SELECT}
        >
          {[
            "bash",
            "python",
            "javascript",
            "typescript",
            "sql",
            "html",
            "css",
            "json",
            "yaml",
            "go",
            "rust",
          ].map((l) => (
            <option key={l} value={l} style={{ background: "var(--color-bg-elevated)" }}>
              {l}
            </option>
          ))}
        </select>
      </div>

      <Sep />

      <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
        <TBtn
          label={
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
              strokeLinecap="round"
            >
              <circle cx="6" cy="6" r="5" />
              <line x1="6" y1="5" x2="6" y2="8" />
              <circle cx="6" cy="3.5" r="0.6" fill="currentColor" stroke="none" />
            </svg>
          }
          title="Callout"
          onClick={() => {
            insertAt(`<Callout type="${calloutType}">\n  Contenu du callout.\n</Callout>\n`);
          }}
        />
        <select
          aria-label="Type d'encadré"
          value={calloutType}
          onChange={(e) => {
            // SAFETY: select options are restricted to the four Callout variants below.
            setCalloutType(e.target.value as "info" | "warning" | "danger" | "success");
          }}
          style={TOOL_SELECT}
        >
          {(["info", "warning", "danger", "success"] as const).map((t) => (
            <option key={t} value={t} style={{ background: "var(--color-bg-elevated)" }}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <Sep />

      <TBtn
        label={
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.4}
            strokeLinecap="round"
          >
            <circle cx="6" cy="6" r="5" />
            <path d="M4.5 4.5 C4.5 3.5 7.5 3.5 7.5 5.5 C7.5 6.5 6 6.5 6 7.5" />
            <circle cx="6" cy="9" r="0.6" fill="currentColor" stroke="none" />
          </svg>
        }
        title="Quiz"
        onClick={() => {
          insertAt(
            '<Quiz\n  id="q-1"\n  question="Ta question ?"\n  options={["Option A", "Option B", "Option C"]}\n  correct={0}\n/>\n',
          );
        }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
        <TBtn
          label={
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="2,4 1,6 2,8" />
              <polyline points="10,4 11,6 10,8" />
              <path d="M5 3 L7 3" />
              <rect x="3" y="2" width="6" height="8" rx="1" />
            </svg>
          }
          title="Sandbox interactif"
          onClick={() => {
            const defaultCode = SANDBOX_DEFAULTS[sandboxLang] ?? "";
            insertAt(
              `<CodePlayground language="${sandboxLang}" starterCode={\`${defaultCode}\`} />\n`,
            );
          }}
        />
        <select
          aria-label="Langage du bac à sable"
          value={sandboxLang}
          onChange={(e) => {
            // SAFETY: select options are restricted to the four sandbox languages below.
            setSandboxLang(e.target.value as "python" | "javascript" | "c" | "asm");
          }}
          style={TOOL_SELECT}
        >
          {(["python", "javascript", "c", "asm"] as const).map((l) => (
            <option key={l} value={l} style={{ background: "var(--color-bg-elevated)" }}>
              {l}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
        <TBtn
          label={
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="1" y="2" width="10" height="8" rx="1" />
              <polyline points="3,5 5,6 3,7" />
              <line x1="6" y1="7" x2="9" y2="7" />
            </svg>
          }
          title="Terminal simulé"
          onClick={() => {
            insertAt(`<SimulatedTerminal shell="${terminalShell}" />\n`);
          }}
        />
        <select
          aria-label="Shell du terminal"
          value={terminalShell}
          onChange={(e) => {
            // SAFETY: select options are restricted to bash and powershell below.
            setTerminalShell(e.target.value as "bash" | "powershell");
          }}
          style={TOOL_SELECT}
        >
          {(["bash", "powershell"] as const).map((s) => (
            <option key={s} value={s} style={{ background: "var(--color-bg-elevated)" }}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <Sep />

      <TBtn
        label={
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <line
              x1="1"
              y1="6"
              x2="11"
              y2="6"
              stroke="currentColor"
              strokeWidth={1.4}
              strokeDasharray="2 2"
            />
          </svg>
        }
        title="Séparateur horizontal"
        onClick={() => {
          insertAt("\n---\n\n");
        }}
      />
    </>
  );
}
