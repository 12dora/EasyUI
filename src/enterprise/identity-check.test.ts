import { describe, expect, it } from "vitest";

import {
  buildIdentityCheckMessage,
  parseSilentIdentityResult,
  readIdentityCheckMessage,
  IDENTITY_CHECK_MESSAGE_TYPE,
} from "./identity-check";

describe("parseSilentIdentityResult", () => {
  it("reads the authenticated hash and ignores unrelated params", () => {
    expect(parseSilentIdentityResult("#outcome=authenticated&token=jwt-1&account=acc-7&state=xyz&next=%2Fapp")).toEqual({
      outcome: "authenticated",
      token: "jwt-1",
      accountId: "acc-7",
    });
  });

  it("accepts a fragment without the leading hash", () => {
    expect(parseSilentIdentityResult("outcome=logged_out&kind=login_required")).toEqual({ outcome: "logged_out", kind: "login_required" });
  });

  it("degrades a missing or unknown outcome to error/malformed", () => {
    for (const hash of ["", "#", "#token=jwt-1&account=acc-7", "#outcome=", "#outcome=whatever"]) {
      expect(parseSilentIdentityResult(hash)).toEqual({ outcome: "error", kind: "malformed" });
    }
  });

  it("refuses an authenticated result that is missing the token or the account", () => {
    expect(parseSilentIdentityResult("#outcome=authenticated&account=acc-7")).toEqual({ outcome: "error", kind: "malformed" });
    expect(parseSilentIdentityResult("#outcome=authenticated&token=jwt-1")).toEqual({ outcome: "error", kind: "malformed" });
    expect(parseSilentIdentityResult("#outcome=authenticated&token=%20&account=acc-7")).toEqual({ outcome: "error", kind: "malformed" });
  });

  it("keeps only short identifier kinds and folds anything else into unknown", () => {
    expect(parseSilentIdentityResult("#outcome=error&kind=State_Mismatch")).toEqual({ outcome: "error", kind: "state_mismatch" });
    expect(parseSilentIdentityResult("#outcome=logged_out")).toEqual({ outcome: "logged_out", kind: "unknown" });
    expect(parseSilentIdentityResult("#outcome=error&kind=%3Cimg%20src%3Dx%3E")).toEqual({ outcome: "error", kind: "unknown" });
    expect(parseSilentIdentityResult(`#outcome=error&kind=${"a".repeat(65)}`)).toEqual({ outcome: "error", kind: "unknown" });
  });
});

describe("identity-check messages", () => {
  it("wraps an outcome with the shared type and carries no extra fields", () => {
    expect(buildIdentityCheckMessage({ outcome: "authenticated", token: "jwt-1", accountId: "acc-7" })).toEqual({
      type: IDENTITY_CHECK_MESSAGE_TYPE,
      outcome: "authenticated",
      token: "jwt-1",
      accountId: "acc-7",
    });
  });

  it("round-trips a parsed hash through the message payload", () => {
    const parsed = parseSilentIdentityResult("#outcome=logged_out&kind=login_required");
    expect(readIdentityCheckMessage(buildIdentityCheckMessage(parsed))).toEqual(parsed);
  });

  it("returns null for anything that is not one of our messages", () => {
    expect(readIdentityCheckMessage(null)).toBeNull();
    expect(readIdentityCheckMessage("easy-enterprise:identity-check")).toBeNull();
    expect(readIdentityCheckMessage({ outcome: "logged_out" })).toBeNull();
    expect(readIdentityCheckMessage({ type: "other", outcome: "logged_out" })).toBeNull();
  });

  it("normalizes a malformed payload of the right type instead of trusting it", () => {
    expect(readIdentityCheckMessage({ type: IDENTITY_CHECK_MESSAGE_TYPE, outcome: "authenticated", token: 42, accountId: "acc-7" })).toEqual({
      outcome: "error",
      kind: "malformed",
    });
  });
});
