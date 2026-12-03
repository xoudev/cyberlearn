import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireAdminAction: vi.fn<() => Promise<{ id: string }>>(),
  toggleActiveWithAudit: vi.fn<(id: string, actorId: string) => Promise<boolean>>(),
  deleteIfUnusedWithAudit:
    vi.fn<(id: string, actorId: string) => Promise<"NOT_FOUND" | "IN_USE" | "DELETED">>(),
  record: vi.fn<(entry: Record<string, unknown>, db?: unknown) => Promise<void>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
  redirect: vi.fn<(url: string) => never>(),
}));

vi.mock("@/lib/auth", () => ({ requireAdminAction: m.requireAdminAction }));
vi.mock("@cyberlearn/db", () => ({
  badgeRepository: {
    toggleActiveWithAudit: m.toggleActiveWithAudit,
    deleteIfUnusedWithAudit: m.deleteIfUnusedWithAudit,
  },
  auditLogRepository: { record: m.record },
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

const { deleteBadgeAction, toggleBadgeActiveAction } = await import("../badge-actions");

const ID = "44444444-4444-4444-8444-444444444444";

function form(id: string): FormData {
  const data = new FormData();
  data.append("id", id);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAdminAction.mockResolvedValue({ id: "admin-1" });
  m.toggleActiveWithAudit.mockResolvedValue(true);
  m.deleteIfUnusedWithAudit.mockResolvedValue("DELETED");
  m.record.mockResolvedValue(undefined);
  m.redirect.mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
});

describe("deleteBadgeAction", () => {
  it("deletes, logs, and goes back to the list", async () => {
    m.deleteIfUnusedWithAudit.mockResolvedValue("DELETED");
    await expect(deleteBadgeAction(form(ID))).rejects.toThrow(
      "NEXT_REDIRECT:/badges?saved=deleted",
    );
    expect(m.deleteIfUnusedWithAudit).toHaveBeenCalledWith(ID, "admin-1");
  });

  it("goes back to the list when the badge is already gone", async () => {
    m.deleteIfUnusedWithAudit.mockResolvedValue("NOT_FOUND");
    await expect(deleteBadgeAction(form(ID))).rejects.toThrow("NEXT_REDIRECT:/badges");
    expect(m.redirect).toHaveBeenCalledWith("/badges");
  });

  it("stays and re-reads the page when somebody has earned it since", async () => {
    m.deleteIfUnusedWithAudit.mockResolvedValue("IN_USE");
    await expect(deleteBadgeAction(form(ID))).resolves.toBeUndefined();
    expect(m.revalidatePath).toHaveBeenCalledWith(`/badges/${ID}/edit`);
  });
});

describe("toggleBadgeActiveAction", () => {
  it("switches and logs the badge via the repository", async () => {
    await toggleBadgeActiveAction(form(ID));
    expect(m.toggleActiveWithAudit).toHaveBeenCalledWith(ID, "admin-1");
    expect(m.revalidatePath).toHaveBeenCalledWith("/badges");
  });
});
