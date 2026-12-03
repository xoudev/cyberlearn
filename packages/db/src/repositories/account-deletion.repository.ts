import { prisma } from "../prisma.js";

/**
 * Account deletion tokens (RGPD art. 17 confirmation flow).
 */
export const accountDeletionRepository = {
  /** Active (unused, non-expired) deletion request expiry for an account. */
  async findActiveExpiry(userId: string, now: Date = new Date()): Promise<Date | null> {
    const row = await prisma.accountDeletionToken.findFirst({
      where: { userId, usedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
      select: { expiresAt: true },
    });
    return row?.expiresAt ?? null;
  },

  /** Looks up a deletion token record by its SHA-256 hash. */
  async findByTokenHash(tokenHash: string) {
    return prisma.accountDeletionToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });
  },

  /**
   * Atomically marks an unused, non-expired token as consumed.
   * Returns true if this caller won the race and may proceed with erasure.
   */
  async consumeToken(id: string, now: Date): Promise<boolean> {
    const res = await prisma.accountDeletionToken.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    return res.count === 1;
  },
};
