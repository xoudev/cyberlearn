// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  DEFAULT_READING_COMFORT,
  applyReadingComfort,
  readReadingComfort,
  sectionShareUrl,
  writeReadingComfort,
} from "../reading-comfort";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    size: () => map.size,
  };
}

describe("reading comfort preferences", () => {
  it("falls back to defaults on empty or corrupt storage", () => {
    const store = memoryStorage();
    expect(readReadingComfort(store)).toEqual(DEFAULT_READING_COMFORT);
    store.setItem("cl:reading-comfort:v1", "{bad-json");
    expect(readReadingComfort(store)).toEqual(DEFAULT_READING_COMFORT);
    store.setItem("cl:reading-comfort:v1", JSON.stringify({ size: "xl", spacing: 42 }));
    expect(readReadingComfort(store)).toEqual(DEFAULT_READING_COMFORT);
  });

  it("persists non-default preferences and clears storage on reset", () => {
    const store = memoryStorage();
    const custom = { size: "lg" as const, spacing: "relaxed" as const, readableFont: true };
    writeReadingComfort(store, custom);
    expect(readReadingComfort(store)).toEqual(custom);
    writeReadingComfort(store, DEFAULT_READING_COMFORT);
    expect(store.size()).toBe(0);
  });

  it("applies and clears root data attributes cleanly", () => {
    const root = document.createElement("html");
    applyReadingComfort(root, { size: "lg", spacing: "relaxed", readableFont: true });
    expect(root.getAttribute("data-reading-size")).toBe("lg");
    expect(root.getAttribute("data-reading-spacing")).toBe("relaxed");
    expect(root.getAttribute("data-reading-font")).toBe("readable");

    applyReadingComfort(root, DEFAULT_READING_COMFORT);
    expect(root.hasAttribute("data-reading-size")).toBe(false);
    expect(root.hasAttribute("data-reading-spacing")).toBe(false);
    expect(root.hasAttribute("data-reading-font")).toBe(false);
  });

  it("builds a shareable section URL with 1-based section query and encoded anchor", () => {
    expect(sectionShareUrl("https://cyberlearn.fr", "/lessons/tcp-ip", 2, "les-ports")).toBe(
      "https://cyberlearn.fr/lessons/tcp-ip?section=3#les-ports",
    );
    expect(sectionShareUrl("https://cyberlearn.fr", "/lessons/tcp-ip", 0, "")).toBe(
      "https://cyberlearn.fr/lessons/tcp-ip?section=1",
    );
  });
});
