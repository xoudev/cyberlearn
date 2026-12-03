import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireAdminAction: vi.fn<() => Promise<{ id: string }>>(),
  updateStatusWithAudit:
    vi.fn<(ticketId: string, status: string, actorId: string) => Promise<void>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
  loggerError: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireAdminAction: m.requireAdminAction }));
vi.mock("@cyberlearn/db", () => ({
  auditLogRepository: {},
  banRepository: {},
  notificationRepository: {},
  ticketRepository: { updateStatusWithAudit: m.updateStatusWithAudit },
}));
vi.mock("@cyberlearn/email", () => ({ sendTicketReplyEmail: vi.fn() }));
vi.mock("@cyberlearn/lib/logger", () => ({
  logger: { error: m.loggerError },
  errorMessage: (error: unknown) => String(error),
}));
vi.mock("@/lib/env", () => ({ env: {} }));
vi.mock("@/lib/learner-url", () => ({ learnerUrl: vi.fn(), learnerSiteUrl: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));

const { updateTicketStatusAction } = await import("../ticket-actions");
const { isTicketStatus, TICKET_STATUSES } = await import("../../tickets/ticket-meta");

const TICKET = "55555555-5555-4555-8555-555555555555";

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAdminAction.mockResolvedValue({ id: "admin-1" });
  m.updateStatusWithAudit.mockResolvedValue(undefined);
});

describe("isTicketStatus", () => {
  it.each(TICKET_STATUSES)("accepts %s", (status) => {
    expect(isTicketStatus(status)).toBe(true);
  });

  it("refuses anything else a control could hand back", () => {
    expect(isTicketStatus("")).toBe(false);
    expect(isTicketStatus("open")).toBe(false);
    expect(isTicketStatus("ARCHIVED")).toBe(false);
  });
});

describe("updateTicketStatusAction", () => {
  it("writes the status and its audit row together", async () => {
    await expect(updateTicketStatusAction(TICKET, "IN_PROGRESS")).resolves.toEqual({ ok: true });
    expect(m.updateStatusWithAudit).toHaveBeenCalledExactlyOnceWith(
      TICKET,
      "IN_PROGRESS",
      "admin-1",
    );
    expect(m.revalidatePath).toHaveBeenCalledWith(`/tickets/${TICKET}`);
  });

  it("says so when the database refuses, rather than throwing to the error page", async () => {
    m.updateStatusWithAudit.mockRejectedValue(new Error("connection reset"));
    const result = await updateTicketStatusAction(TICKET, "RESOLVED");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/n'a pas pu être changé/u);
    expect(m.loggerError).toHaveBeenCalled();
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });
});
