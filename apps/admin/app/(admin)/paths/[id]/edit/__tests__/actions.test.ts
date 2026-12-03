/**
 * Saving a path from the console. The bug: the action deleted every link of
 * the path and created them again at 0-based positions without moduleId, so
 * one save emptied the modules the sync had filled. It now hands the ordered
 * lessons to pathRepository.replaceLessons, in the transaction that updates
 * the path, and never deletes the links itself.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireAdminAction: vi.fn(),
  findForConsoleEditCheck: vi.fn(),
  findConflicts: vi.fn(),
  updateWithLessonsAndAudit: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock("@cyberlearn/lib/logger", () => ({
  logger: { error: m.loggerError },
  errorMessage: (err: unknown) => (err instanceof Error ? err.message : String(err)),
}));

vi.mock("@/lib/auth", () => ({ requireAdminAction: m.requireAdminAction }));
vi.mock("@cyberlearn/db", () => ({
  pathRepository: {
    findForConsoleEditCheck: m.findForConsoleEditCheck,
    findConflicts: m.findConflicts,
    updateWithLessonsAndAudit: m.updateWithLessonsAndAudit,
  },
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const { updatePathAction } = await import("../actions");

const PATH = "11111111-1111-4111-8111-111111111111";
const L1 = "22222222-2222-4222-8222-222222222222";
const L2 = "33333333-3333-4333-8333-333333333333";

function form(lessonIds: string[]): FormData {
  const data = new FormData();
  const fields: Record<string, string> = {
    refCode: "CL-PATH-102-V01",
    slug: "linux",
    title: "Linux : de zéro à l'autonomie",
    description: "Administrer seul un serveur Linux.",
    category: "DEV",
    track: "SKILL",
    difficulty: "BEGINNER",
    estimatedHours: "60",
    coverImageUrl: "",
    status: "PUBLISHED",
    lessonIds: JSON.stringify(lessonIds),
  };
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAdminAction.mockResolvedValue({ id: "admin-1" });
  m.findForConsoleEditCheck.mockResolvedValue({
    id: PATH,
    refCode: "CL-PATH-102-V01",
    slug: "linux",
    status: "PUBLISHED",
    publishedAt: new Date("2026-10-01T00:00:00Z"),
  });
  m.findConflicts.mockResolvedValue({ refCodeConflict: false, slugConflict: false });
  m.updateWithLessonsAndAudit.mockResolvedValue(undefined);
});

describe("updatePathAction", () => {
  it("hands the lessons, in order, to the repository inside the path's transaction", async () => {
    await expect(updatePathAction(PATH, {}, form([L2, L1]))).rejects.toThrow("REDIRECT /paths");

    const expectedMeta: unknown = expect.objectContaining({ lessonCount: 2 });
    expect(m.updateWithLessonsAndAudit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        id: PATH,
        orderedLessonIds: [L2, L1],
        actorId: "admin-1",
        auditMetadata: expectedMeta,
      }),
    );
  });

  it("gives the transaction time to write a long path, row after row", async () => {
    await expect(updatePathAction(PATH, {}, form([L2, L1]))).rejects.toThrow("REDIRECT /paths");
    expect(m.updateWithLessonsAndAudit).toHaveBeenCalledWith(
      expect.objectContaining({ timeoutMs: 60_000 }),
    );
  });

  it("logs a failed save and answers with the generic error", async () => {
    m.updateWithLessonsAndAudit.mockRejectedValueOnce(new Error("Transaction already closed"));
    const state = await updatePathAction(PATH, {}, form([L1]));
    expect(state.error).toBe("Erreur lors de la mise à jour.");
    expect(m.loggerError).toHaveBeenCalledWith(
      { scope: "admin", err: "Transaction already closed" },
      "path update failed",
    );
  });

  it("empties the path when the list is empty, still through the repository", async () => {
    await expect(updatePathAction(PATH, {}, form([]))).rejects.toThrow("REDIRECT /paths");
    expect(m.updateWithLessonsAndAudit).toHaveBeenCalledWith(
      expect.objectContaining({ id: PATH, orderedLessonIds: [] }),
    );
  });

  it("writes nothing when the lesson list cannot be read", async () => {
    const data = form([]);
    data.set("lessonIds", "[not json");
    const state = await updatePathAction(PATH, {}, data);
    expect(state.fieldErrors?.lessonIds).toBe("Liste de leçons illisible.");
    expect(m.updateWithLessonsAndAudit).not.toHaveBeenCalled();
  });
});
