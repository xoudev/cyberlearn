import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireAdminAction: vi.fn<() => Promise<{ id: string }>>(),
  findStatusById: vi.fn<(id: string) => Promise<unknown>>(),
  updateStatusWithAudit:
    vi.fn<(pathId: string, fromStatus: string, status: string, actorId: string) => Promise<void>>(),
  record: vi.fn<(entry: Record<string, unknown>, db?: unknown) => Promise<void>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock("@/lib/auth", () => ({ requireAdminAction: m.requireAdminAction }));
vi.mock("@cyberlearn/db", () => ({
  pathRepository: {
    findStatusById: m.findStatusById,
    updateStatusWithAudit: m.updateStatusWithAudit,
  },
  auditLogRepository: { record: m.record },
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { updatePathStatusAction } = await import("../path-actions");

const ID = "55555555-5555-4555-8555-555555555555";
const NOW = new Date("2026-10-18T09:00:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAdminAction.mockResolvedValue({ id: "admin-1" });
  m.updateStatusWithAudit.mockResolvedValue(undefined);
  m.record.mockResolvedValue(undefined);
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("updatePathStatusAction", () => {
  it("publishes, stamps the date, and logs the change in the same transaction", async () => {
    m.findStatusById.mockResolvedValue({ id: ID, status: "DRAFT" });

    await expect(updatePathStatusAction(ID, "PUBLISHED")).resolves.toEqual({});

    expect(m.updateStatusWithAudit).toHaveBeenCalledExactlyOnceWith(
      ID,
      "DRAFT",
      "PUBLISHED",
      "admin-1",
    );
  });

  it("archives without touching the publication date", async () => {
    m.findStatusById.mockResolvedValue({ id: ID, status: "PUBLISHED" });

    await updatePathStatusAction(ID, "ARCHIVED");

    expect(m.updateStatusWithAudit).toHaveBeenCalledExactlyOnceWith(
      ID,
      "PUBLISHED",
      "ARCHIVED",
      "admin-1",
    );
    expect(m.revalidatePath).toHaveBeenCalledWith("/paths");
    expect(m.revalidatePath).toHaveBeenCalledWith("/paths/archives");
  });

  it("writes nothing for a path that does not exist", async () => {
    m.findStatusById.mockResolvedValue(null);

    await expect(updatePathStatusAction(ID, "PUBLISHED")).resolves.toEqual({
      error: "Parcours introuvable.",
    });
    expect(m.updateStatusWithAudit).not.toHaveBeenCalled();
  });
});
