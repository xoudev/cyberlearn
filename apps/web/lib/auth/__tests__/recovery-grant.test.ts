import { describe, expect, it } from "vitest";
import {
  RECOVERY_GRANT_COOKIE,
  RECOVERY_GRANT_MAX_AGE_SECONDS,
  hasRecoveryGrant,
  issueRecoveryGrant,
} from "../recovery-grant";

function store(value: string | undefined) {
  return {
    get: (name: string) =>
      name === RECOVERY_GRANT_COOKIE && value !== undefined ? { value } : undefined,
  };
}

describe("recovery-grant", () => {
  it("accepts a freshly signed grant for the matching user", () => {
    const now = 1_700_000_000;
    const token = issueRecoveryGrant("user-a", now);
    expect(hasRecoveryGrant(store(token), "user-a", now + 60)).toBe(true);
  });

  it("rejects bare unsigned values such as '1'", () => {
    expect(hasRecoveryGrant(store("1"), "user-a")).toBe(false);
  });

  it("rejects a grant signed for a different user", () => {
    const now = 1_700_000_000;
    const token = issueRecoveryGrant("user-a", now);
    expect(hasRecoveryGrant(store(token), "user-b", now + 10)).toBe(false);
  });

  it("rejects an expired or tampered grant", () => {
    const now = 1_700_000_000;
    const token = issueRecoveryGrant("user-a", now);
    expect(hasRecoveryGrant(store(token), "user-a", now + RECOVERY_GRANT_MAX_AGE_SECONDS + 1)).toBe(
      false,
    );
    expect(hasRecoveryGrant(store(`${token}x`), "user-a", now + 10)).toBe(false);
  });
});
