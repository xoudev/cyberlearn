import { describe, expect, it } from "vitest";
import { checkLessonMdx } from "./check.js";

describe("remarkLiteralValuesOnly HTML/attribute hardening", () => {
  it("blocks dangerouslySetInnerHTML even with literal object values", async () => {
    const res = await checkLessonMdx(
      `## Section\n\n<div dangerouslySetInnerHTML={{ __html: "<img src=x onerror=alert(1)>" }} />\n`,
    );
    expect(res.ok).toBe(false);
  });

  it("blocks dangerous HTML elements (<style>, <iframe>, <meta>, <form>, <script>)", async () => {
    for (const snippet of [
      `<style>body { display: none }</style>`,
      `<iframe src="https://cyberlearn.fr/dashboard" />`,
      `<meta httpEquiv="refresh" content="0;url=https://evil.example" />`,
      `<form action="https://evil.example"><p>login</p></form>`,
      `<script>alert(1)</script>`,
    ]) {
      const res = await checkLessonMdx(`## Section\n\n${snippet}\n`);
      expect(res.ok, `expected refusal for ${snippet}`).toBe(false);
    }
  });

  it("blocks event handlers and unsafe URL schemes", async () => {
    for (const snippet of [
      `<a href="javascript:alert(1)">click</a>`,
      `<a href={"javascript:alert(1)"}>click</a>`,
      `<img src="data:text/html,<script>alert(1)</script>" alt="x" />`,
      `<div onClick="alert(1)">x</div>`,
      `<div style={{ color: "red" }}>x</div>`,
    ]) {
      const res = await checkLessonMdx(`## Section\n\n${snippet}\n`);
      expect(res.ok, `expected refusal for ${snippet}`).toBe(false);
    }
  });

  it("allows safe Markdown HTML and registered lesson components", async () => {
    const res = await checkLessonMdx(
      `## Section\n\n<a href="https://cyberlearn.fr/catalogue">Catalogue</a>\n\n<Callout type="info" title="Note">Texte.</Callout>\n`,
    );
    expect(res.ok).toBe(true);
  });
});
