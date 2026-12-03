// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MockReviewItem } from "@cyberlearn/lib/exam/mock";
import { MissedReviewSession, missedItemsOf } from "../missed-review-session";

afterEach(cleanup);

const ITEMS: MockReviewItem[] = [
  {
    index: 0,
    domain: "Réseau",
    question: "Quel port utilise HTTPS par défaut ?",
    options: ["80", "443", "22"],
    correct: 1,
    selected: 0,
    right: false,
    explanation: "HTTPS fonctionne par défaut sur TCP/443.",
  },
  {
    index: 1,
    domain: "Linux",
    question: "Quelle commande affiche le répertoire courant ?",
    options: ["pwd", "ls", "cd"],
    correct: 0,
    selected: 0,
    right: true,
    explanation: "pwd signifie print working directory.",
  },
  {
    index: 2,
    domain: "Web",
    question: "Quel en-tête empêche le sniffing MIME ?",
    options: ["X-Frame-Options", "X-Content-Type-Options"],
    correct: 1,
    selected: null,
    right: false,
    explanation: "X-Content-Type-Options: nosniff bloque le sniffing.",
  },
];

describe("missedItemsOf", () => {
  it("keeps only wrong and blank questions in order", () => {
    expect(missedItemsOf(ITEMS).map((i) => i.index)).toEqual([0, 2]);
  });
});

describe("MissedReviewSession", () => {
  it("steps through missed questions, loops on remaining misses, and celebrates full mastery", () => {
    const onClose = vi.fn();
    render(
      <MissedReviewSession
        pathTitle="Sécurité Web"
        items={missedItemsOf(ITEMS)}
        onClose={onClose}
      />,
    );

    // Question 1: pick wrong option first
    expect(screen.getByText("Quel port utilise HTTPS par défaut ?")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /80/ }));
    expect(screen.getByText(/HTTPS fonctionne par défaut sur TCP\/443/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Question suivante/ }));

    // Question 2: pick right option
    expect(screen.getByText("Quel en-tête empêche le sniffing MIME ?")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /X-Content-Type-Options/ }));
    expect(screen.getByText(/Bonne réponse !/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Voir le bilan/ }));

    // Round summary offers retry for the 1 remaining miss
    expect(screen.getByText(/1 corrigée sur 2/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Rejouer les 1 erreur restante/ }));

    // Retry round: now answer correctly
    fireEvent.click(screen.getByRole("button", { name: /443/ }));
    fireEvent.click(screen.getByRole("button", { name: /Voir le bilan/ }));
    expect(screen.getByText("Toutes tes erreurs sont corrigées.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Retour à la correction/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
