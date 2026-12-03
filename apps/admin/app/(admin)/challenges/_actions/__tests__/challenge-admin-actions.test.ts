import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireAdminAction: vi.fn<() => Promise<{ id: string }>>(),
  createWithAudit:
    vi.fn<
      (
        data: unknown,
        actorId: string,
        auditMetadata: Record<string, unknown>,
      ) => Promise<{ id: string }>
    >(),
  updateWithAudit:
    vi.fn<
      (
        id: string,
        data: unknown,
        selectBefore: unknown,
        computeChanged: (before: Record<string, unknown>) => string[],
        actorId: string,
      ) => Promise<"missing" | "updated">
    >(),
  setActiveWithAudit: vi.fn<(id: string, isActive: boolean, actorId: string) => Promise<void>>(),
  findForDeleteCheck:
    vi.fn<
      (id: string) => Promise<{ refCode: string; title: string; progressCount: number } | null>
    >(),
  deleteWithAudit:
    vi.fn<
      (id: string, meta: { refCode: string; title: string }, actorId: string) => Promise<void>
    >(),
  createHintWithAudit:
    vi.fn<
      (
        challengeId: string,
        data: { content: string; xpCost: number; orderIndex: number },
        actorId: string,
      ) => Promise<void>
    >(),
  updateHintWithAudit:
    vi.fn<
      (hintId: string, data: { content: string; xpCost: number }, actorId: string) => Promise<void>
    >(),
  deleteHintWithAudit: vi.fn<(hintId: string, actorId: string) => Promise<void>>(),
  isUsed: vi.fn<(id: string) => Promise<boolean>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
  redirect: vi.fn<(url: string) => never>(),
}));

vi.mock("@/lib/auth", () => ({ requireAdminAction: m.requireAdminAction }));
vi.mock("@cyberlearn/db", () => ({
  challengeRepository: {
    createWithAudit: m.createWithAudit,
    updateWithAudit: m.updateWithAudit,
    setActiveWithAudit: m.setActiveWithAudit,
    findForDeleteCheck: m.findForDeleteCheck,
    deleteWithAudit: m.deleteWithAudit,
    createHintWithAudit: m.createHintWithAudit,
    updateHintWithAudit: m.updateHintWithAudit,
    deleteHintWithAudit: m.deleteHintWithAudit,
  },
  JSON_NULL_IN_DB: "DbNull",
  tournamentRepository: { isUsed: m.isUsed },
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

const {
  createChallengeAction,
  createHintAction,
  deleteChallengeAction,
  deleteHintAction,
  setChallengeActiveAction,
  updateChallengeAction,
  updateHintAction,
} = await import("../challenge-admin-actions");

const ID = "88888888-8888-4888-8888-888888888888";
const HINT = "99999999-9999-4999-8999-999999999999";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

const FIELDS = {
  refCode: "CL-CHL-001",
  slug: "le-journal",
  title: "Le journal",
  description: "Retrouve le flag dans le journal.",
  instructions: "Lis le journal.",
  category: "CYBERSEC",
  difficulty: "BEGINNER",
  type: "CTF",
  xpReward: "100",
  timeLimitMin: "0",
  maxAttempts: "3",
  flag: "CL{nouveau}",
  orderIndex: "0",
};

const STORED = {
  refCode: "CL-CHL-001",
  slug: "le-journal",
  title: "Le journal",
  description: "Retrouve le flag dans le journal.",
  instructions: "Lis le journal.",
  category: "CYBERSEC",
  difficulty: "BEGINNER",
  type: "CTF",
  xpReward: 100,
  timeLimitMin: 0,
  maxAttempts: 3,
  flag: "CL{ancien}",
  machine: null,
  starterCode: null,
  orderIndex: 0,
  prerequisiteId: null,
  attachmentUrl: null,
  resourceUrl: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAdminAction.mockResolvedValue({ id: "admin-1" });
  m.createWithAudit.mockResolvedValue({ id: ID });
  m.updateWithAudit.mockResolvedValue("updated");
  m.setActiveWithAudit.mockResolvedValue(undefined);
  m.findForDeleteCheck.mockResolvedValue({
    refCode: "CL-CHL-001",
    title: "Le journal",
    progressCount: 0,
  });
  m.deleteWithAudit.mockResolvedValue(undefined);
  m.isUsed.mockResolvedValue(false);
  m.createHintWithAudit.mockResolvedValue(undefined);
  m.updateHintWithAudit.mockResolvedValue(undefined);
  m.deleteHintWithAudit.mockResolvedValue(undefined);
  m.redirect.mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
});

describe("the challenge itself", () => {
  it("logs a creation, without the flag", async () => {
    await expect(createChallengeAction({}, form(FIELDS))).rejects.toThrow(
      `NEXT_REDIRECT:/challenges/${ID}/edit?saved=created`,
    );
    expect(m.createWithAudit).toHaveBeenCalledOnce();
    const [, actorId, auditMeta] = m.createWithAudit.mock.calls[0] ?? [];
    expect(actorId).toBe("admin-1");
    expect(auditMeta).toEqual({ refCode: "CL-CHL-001", title: "Le journal", type: "CTF" });
    expect(JSON.stringify(auditMeta)).not.toContain("CL{");
  });

  it("logs which fields an edit changed, the flag by name and never by value", async () => {
    await expect(updateChallengeAction(ID, {}, form(FIELDS))).resolves.toEqual({});
    expect(m.updateWithAudit).toHaveBeenCalledOnce();
    const [id, , , computeChanged, actorId] = m.updateWithAudit.mock.calls[0] ?? [];
    expect(id).toBe(ID);
    expect(actorId).toBe("admin-1");
    const changed = computeChanged?.(STORED);
    expect(changed).toEqual(["flag"]);
    expect(JSON.stringify(changed)).not.toMatch(/ancien|nouveau/u);
  });

  it("says when the challenge is gone, and logs nothing", async () => {
    m.updateWithAudit.mockResolvedValueOnce("missing");
    const result = await updateChallengeAction(ID, {}, form(FIELDS));
    expect(result.error).toMatch(/n'existe plus/u);
  });

  it.each([true, false])("logs switching it %s", async (isActive) => {
    await setChallengeActiveAction(ID, isActive);
    expect(m.setActiveWithAudit).toHaveBeenCalledWith(ID, isActive, "admin-1");
  });

  it("logs a deletion with what the challenge was called", async () => {
    await expect(deleteChallengeAction(ID)).rejects.toThrow(
      "NEXT_REDIRECT:/challenges?saved=deleted",
    );
    expect(m.deleteWithAudit).toHaveBeenCalledWith(
      ID,
      { refCode: "CL-CHL-001", title: "Le journal" },
      "admin-1",
    );
  });

  it("logs nothing when a deletion is refused", async () => {
    m.findForDeleteCheck.mockResolvedValueOnce({
      refCode: "CL-CHL-001",
      title: "Le journal",
      progressCount: 4,
    });
    const result = await deleteChallengeAction(ID);
    expect(result.error).toMatch(/4 progression/u);
    expect(m.deleteWithAudit).not.toHaveBeenCalled();
  });
});

describe("its hints", () => {
  it("delegates hint CRUD and audit to the repository", async () => {
    await createHintAction(ID, "Regarde la date.", 10, 0);
    await updateHintAction(HINT, "Regarde l'heure.", 20);
    await deleteHintAction(HINT);

    expect(m.createHintWithAudit).toHaveBeenCalledWith(
      ID,
      { content: "Regarde la date.", xpCost: 10, orderIndex: 0 },
      "admin-1",
    );
    expect(m.updateHintWithAudit).toHaveBeenCalledWith(
      HINT,
      { content: "Regarde l'heure.", xpCost: 20 },
      "admin-1",
    );
    expect(m.deleteHintWithAudit).toHaveBeenCalledWith(HINT, "admin-1");
  });
});
