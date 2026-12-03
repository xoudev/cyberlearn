import { describe, expect, it } from "vitest";
import { parseSafeMatter } from "../safe-matter";

describe("parseSafeMatter", () => {
  it("parses standard YAML frontmatter", () => {
    const mdx = `---\nrefCode: CL-SEC-001\ntitle: "Test"\n---\nBody content`;
    const parsed = parseSafeMatter(mdx);
    expect(parsed.data).toEqual({ refCode: "CL-SEC-001", title: "Test" });
    expect(parsed.content.trim()).toBe("Body content");
  });

  it("refuses ---js and ---javascript frontmatter without executing code", () => {
    let executed = false;
    const g = globalThis as unknown as { __safeMatterProbe?: () => void };
    g.__safeMatterProbe = () => {
      executed = true;
    };
    try {
      const jsPayload = `---js\n{ title: (globalThis.__safeMatterProbe(), "pwn") }\n---\nBody`;
      const javascriptPayload = `---javascript\n{ title: (globalThis.__safeMatterProbe(), "pwn") }\n---\nBody`;
      expect(() => parseSafeMatter(jsPayload)).toThrow(/désactivés/);
      expect(() => parseSafeMatter(javascriptPayload)).toThrow(/désactivés/);
      expect(executed).toBe(false);
    } finally {
      delete g.__safeMatterProbe;
    }
  });
});
