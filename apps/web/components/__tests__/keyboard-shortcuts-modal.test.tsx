// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { KeyboardShortcutsModal, openShortcutsModal } from "../keyboard-shortcuts-modal";

afterEach(cleanup);

describe("KeyboardShortcutsModal", () => {
  it("opens and toggles when pressing ? outside editable fields", () => {
    render(<KeyboardShortcutsModal />);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.keyDown(document, { key: "?" });
    expect(screen.getByRole("dialog", { name: /Raccourcis clavier/i })).toBeDefined();
    expect(screen.getByText("Section précédente")).toBeDefined();

    fireEvent.keyDown(document, { key: "?" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ignores ? while typing in an input or textarea", () => {
    render(
      <div>
        <input aria-label="Champ" />
        <KeyboardShortcutsModal />
      </div>,
    );
    const input = screen.getByLabelText("Champ");
    fireEvent.keyDown(input, { key: "?" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens via the programmatic openShortcutsModal helper", () => {
    render(<KeyboardShortcutsModal />);
    act(() => {
      openShortcutsModal();
    });
    expect(screen.getByRole("dialog", { name: /Raccourcis clavier/i })).toBeDefined();
  });
});
