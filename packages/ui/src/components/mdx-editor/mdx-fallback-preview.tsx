"use client";

import React from "react";
import { lessonComponent } from "@cyberlearn/lib/mdx-components";
import { ACCENT, BORDER, MONO } from "../../lib/palette.js";
import { inlineTokens, innerText, parseStringProps, stripImportDeclarations } from "../mdx-source";

const DANGER = "var(--color-danger)";

function renderInline(text: string): React.ReactNode {
  return inlineTokens(text).map((token, i) => {
    switch (token.kind) {
      case "strong":
        return (
          <strong key={i} style={{ color: "var(--color-text-primary)", fontWeight: 700 }}>
            {token.text}
          </strong>
        );
      case "em":
        return (
          <em key={i} style={{ color: "var(--color-text-secondary)" }}>
            {token.text}
          </em>
        );
      case "code":
        return (
          <code
            key={i}
            style={{
              fontFamily: MONO,
              background: "var(--color-bg-overlay)",
              color: ACCENT,
              padding: "1px 5px",
              fontSize: "0.88em",
            }}
          >
            {token.text}
          </code>
        );
      case "link":
        return (
          <span
            key={i}
            style={{ color: "var(--color-info)", textDecoration: "underline", cursor: "pointer" }}
          >
            {token.text}
          </span>
        );
      case "text":
        return <React.Fragment key={i}>{token.text}</React.Fragment>;
    }
  });
}

function PreviewComponent({ source }: { source: string }): React.ReactElement {
  const nameMatch = /^<([A-Z]\w*)/.exec(source);
  const name = nameMatch?.[1] ?? "Unknown";
  const props = parseStringProps(source);
  const inner = innerText(source);

  if (name === "Callout") {
    const type = props.type ?? "info";
    const meta: Record<string, { border: string; bg: string; color: string; label: string }> = {
      info: {
        border: "var(--color-info)",
        bg: "color-mix(in srgb, var(--color-info) 8%, transparent)",
        color: "var(--color-info)",
        label: "INFO",
      },
      warning: {
        border: "var(--color-warning)",
        bg: "color-mix(in srgb, var(--color-warning) 8%, transparent)",
        color: "var(--color-warning)",
        label: "ATTENTION",
      },
      danger: {
        border: DANGER,
        bg: "color-mix(in srgb, var(--color-danger) 8%, transparent)",
        color: DANGER,
        label: "DANGER",
      },
      success: {
        border: ACCENT,
        bg: "color-mix(in srgb, var(--cosmetic-accent) 8%, transparent)",
        color: ACCENT,
        label: "SUCCÈS",
      },
    };
    // SAFETY: fallback to info when type is unknown
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const c = meta[type] ?? meta.info!;
    return (
      <div
        style={{
          margin: "14px 0",
          padding: "12px 16px",
          background: c.bg,
          border: `1px solid color-mix(in srgb, ${c.border} 27%, transparent)`,
          borderLeft: `3px solid ${c.border}`,
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 9,
            fontWeight: 700,
            color: c.color,
            letterSpacing: "0.12em",
            marginBottom: 6,
          }}
        >
          {c.label}
        </div>
        <p
          style={{
            margin: 0,
            fontSize: 13,
            color: "var(--color-text-secondary)",
            lineHeight: 1.65,
          }}
        >
          {inner || "…"}
        </p>
      </div>
    );
  }

  if (name === "Quiz") {
    return (
      <div
        style={{
          margin: "14px 0",
          padding: "14px 16px",
          background: "var(--color-bg-elevated)",
          border: `1px solid ${BORDER}`,
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 9,
            color: "var(--color-text-muted)",
            letterSpacing: "0.1em",
            marginBottom: 8,
          }}
        >
          QUIZ · {props.id ?? "?"}
        </div>
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-text-primary)", fontWeight: 600 }}>
          {props.question ?? "Question…"}
        </p>
        {props.options && (
          <p
            style={{
              margin: "6px 0 0",
              fontSize: 11,
              color: "var(--color-text-muted)",
              fontFamily: MONO,
            }}
          >
            {props.options}
          </p>
        )}
      </div>
    );
  }

  if (name === "CodeBlock" || name === "CodePlayground") {
    const lang = props.lang ?? props.language ?? "code";
    return (
      <div
        style={{
          margin: "14px 0",
          background: "var(--color-bg-elevated)",
          border: "1px solid var(--color-border-subtle)",
          borderLeft: `3px solid ${ACCENT}`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "5px 14px",
            borderBottom: "1px solid var(--color-border-subtle)",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span
            style={{
              fontFamily: MONO,
              fontSize: 9,
              color: ACCENT,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            {lang}
          </span>
          {name === "CodePlayground" && (
            <span
              style={{
                marginLeft: "auto",
                fontFamily: MONO,
                fontSize: 9,
                color: "var(--color-info)",
              }}
            >
              interactif
            </span>
          )}
        </div>
        <pre
          style={{
            margin: 0,
            padding: "10px 14px",
            fontFamily: MONO,
            fontSize: 12,
            color: "var(--color-text-muted)",
            lineHeight: 1.6,
          }}
        >
          {inner || "// …"}
        </pre>
      </div>
    );
  }

  if (name === "Image") {
    return (
      <div
        style={{
          margin: "14px 0",
          padding: "18px",
          background: "var(--color-bg-elevated)",
          border: `1px dashed ${BORDER}`,
          textAlign: "center",
        }}
      >
        <span style={{ fontFamily: MONO, fontSize: 11, color: "var(--color-text-muted)" }}>
          Image : {props.alt ?? props.src ?? "sans légende"}
        </span>
      </div>
    );
  }

  const spec = lessonComponent(name);
  const heading = props.title ?? props.question ?? props.caption ?? props.id;
  return (
    <div
      style={{
        margin: "10px 0",
        padding: "8px 12px",
        background: "var(--color-bg-elevated)",
        border: "1px solid var(--color-border-default)",
        display: "flex",
        alignItems: "baseline",
        gap: 8,
        flexWrap: "wrap",
      }}
    >
      <span
        style={{
          fontFamily: MONO,
          fontSize: 9,
          color: "var(--color-info)",
          letterSpacing: "0.1em",
        }}
      >
        {spec ? spec.label.toUpperCase() : "COMPOSANT"}
      </span>
      <code style={{ fontFamily: MONO, fontSize: 11, color: "var(--color-text-muted)" }}>
        &lt;{name}&gt;
      </code>
      {heading !== undefined && (
        <span style={{ fontSize: 12, color: "var(--color-text-secondary)", flexBasis: "100%" }}>
          {heading}
        </span>
      )}
      {!spec && (
        <span style={{ fontSize: 11, color: DANGER, flexBasis: "100%" }}>
          Composant inconnu de la leçon : il ne sera pas rendu.
        </span>
      )}
    </div>
  );
}

/** Fast regex-based preview used when the server preview iframe is not active. */
export function MdxPreview({ content }: { content: string }): React.ReactElement {
  const body = stripImportDeclarations(content.replace(/^---[\s\S]*?---\n?/, ""));
  const lines = body.split("\n");
  const elements: React.ReactElement[] = [];
  let idx = 0;
  let k = 0;
  let h2Idx = 0;

  while (idx < lines.length) {
    const line = lines[idx] ?? "";

    if (line.trim() === "") {
      idx++;
      continue;
    }

    const h1 = /^#\s+(.+)/.exec(line);
    if (h1) {
      elements.push(
        <h1
          key={k++}
          style={{
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
            fontWeight: 700,
            fontSize: 22,
            color: "var(--color-text-primary)",
            margin: "20px 0 12px",
            letterSpacing: "-0.02em",
            lineHeight: 1.2,
          }}
        >
          {renderInline(h1[1] ?? "")}
        </h1>,
      );
      idx++;
      continue;
    }

    const h2 = /^##\s+(.+)/.exec(line);
    if (h2) {
      h2Idx++;
      elements.push(
        <h2
          key={k++}
          style={{
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
            fontWeight: 700,
            fontSize: 22,
            color: "var(--color-text-primary)",
            margin: "24px 0 10px",
            paddingLeft: 14,
            borderLeft: `3px solid ${ACCENT}`,
            letterSpacing: "-0.02em",
            lineHeight: 1.15,
          }}
        >
          <span
            style={{
              fontFamily: MONO,
              fontSize: 11,
              color: "var(--color-text-muted)",
              marginRight: 8,
              fontWeight: 500,
            }}
          >
            {String(h2Idx).padStart(2, "0")}
          </span>
          {renderInline(h2[1] ?? "")}
        </h2>,
      );
      idx++;
      continue;
    }

    const h3 = /^###\s+(.+)/.exec(line);
    if (h3) {
      elements.push(
        <h3
          key={k++}
          style={{
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
            fontWeight: 600,
            fontSize: 15,
            color: "var(--color-text-secondary)",
            margin: "16px 0 6px",
            letterSpacing: "0.01em",
          }}
        >
          {renderInline(h3[1] ?? "")}
        </h3>,
      );
      idx++;
      continue;
    }

    if (/^---+$/.test(line)) {
      elements.push(
        <hr key={k++} style={{ border: 0, borderTop: `1px solid ${BORDER}`, margin: "18px 0" }} />,
      );
      idx++;
      continue;
    }

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim() || "text";
      const code: string[] = [];
      idx++;
      while (idx < lines.length && !(lines[idx] ?? "").startsWith("```")) {
        code.push(lines[idx] ?? "");
        idx++;
      }
      idx++;
      elements.push(
        <div
          key={k++}
          style={{
            margin: "14px 0",
            background: "var(--color-bg-elevated)",
            border: "1px solid var(--color-border-subtle)",
            borderLeft: `3px solid ${ACCENT}`,
            overflow: "hidden",
          }}
        >
          <div
            style={{ padding: "5px 14px", borderBottom: "1px solid var(--color-border-subtle)" }}
          >
            <span
              style={{
                fontFamily: MONO,
                fontSize: 9,
                color: ACCENT,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              {lang}
            </span>
          </div>
          <pre
            style={{
              margin: 0,
              padding: "10px 14px",
              fontFamily: MONO,
              fontSize: 12,
              color: "var(--color-text-secondary)",
              lineHeight: 1.6,
              overflowX: "auto",
            }}
          >
            {code.join("\n")}
          </pre>
        </div>,
      );
      continue;
    }

    if (/^[-*+]\s/.test(line)) {
      const items: string[] = [];
      while (idx < lines.length && /^[-*+]\s/.test(lines[idx] ?? "")) {
        items.push((lines[idx] ?? "").slice(2));
        idx++;
      }
      elements.push(
        <ul key={k++} style={{ margin: "10px 0", paddingLeft: 16, listStyle: "none" }}>
          {items.map((item, i) => (
            <li
              key={i}
              style={{
                color: "var(--color-text-secondary)",
                fontSize: 13,
                lineHeight: 1.7,
                marginBottom: 3,
                display: "flex",
                gap: 8,
              }}
            >
              <span style={{ color: ACCENT, flexShrink: 0, marginTop: 1 }}>›</span>
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^<[A-Z]/.test(line)) {
      const compLines: string[] = [line];
      if (!line.includes("/>") && !/<\/[A-Z]/.test(line)) {
        idx++;
        while (idx < lines.length) {
          const cl = lines[idx] ?? "";
          compLines.push(cl);
          idx++;
          if (cl.includes("/>") || /<\/[A-Z]/.test(cl)) break;
        }
      } else {
        idx++;
      }
      elements.push(<PreviewComponent key={k++} source={compLines.join("\n")} />);
      continue;
    }

    const paras: string[] = [];
    while (
      idx < lines.length &&
      (lines[idx] ?? "").trim() !== "" &&
      !/^#{1,6}\s/.test(lines[idx] ?? "") &&
      !(lines[idx] ?? "").startsWith("```") &&
      !/^[-*+]\s/.test(lines[idx] ?? "") &&
      !/^<[A-Z]/.test(lines[idx] ?? "") &&
      !/^---+$/.test(lines[idx] ?? "")
    ) {
      paras.push(lines[idx] ?? "");
      idx++;
    }
    if (paras.length > 0) {
      elements.push(
        <p
          key={k++}
          style={{
            color: "var(--color-text-secondary)",
            fontSize: 15,
            lineHeight: 1.75,
            margin: "10px 0",
          }}
        >
          {renderInline(paras.join(" "))}
        </p>,
      );
    }
  }

  if (elements.length === 0) {
    return (
      <div
        style={{
          padding: "48px 0",
          textAlign: "center",
          color: "var(--color-text-muted)",
          fontFamily: MONO,
          fontSize: 11,
          letterSpacing: "0.08em",
        }}
      >
        {"// commencez à écrire du MDX…"}
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "var(--font-sans)", color: "var(--color-text-secondary)" }}>
      {elements}
    </div>
  );
}
