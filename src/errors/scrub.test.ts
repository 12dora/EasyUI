import { describe, expect, it } from "vitest";

import type { ErrorReport } from "./report";
import { SCRUB_REPLACEMENT, scrubErrorReport, scrubUrlText } from "./scrub";

const R = SCRUB_REPLACEMENT;

function baseReport(overrides: Partial<ErrorReport> = {}): ErrorReport {
  return {
    name: "Error",
    message: "boom",
    source: "manual",
    page: "/orders",
    appVersion: "1.0.0",
    userAgent: "UA",
    webView: "browser",
    occurredAt: "2026-03-01T04:00:00.000Z",
    ...overrides,
  };
}

describe("scrubUrlText", () => {
  it.each([
    ["token", "https://a.example.com/x?token=abc&p=1", `https://a.example.com/x?token=${R}&p=1`],
    ["code + state", "/cb?code=1&state=2", `/cb?code=${R}&state=${R}`],
    ["access_token / id_token", "x?access_token=a&id_token=b", `x?access_token=${R}&id_token=${R}`],
    ["camelCase authCode", "x?authCode=a", `x?authCode=${R}`],
    ["upper case", "x?TOKEN=a&Password=b", `x?TOKEN=${R}&Password=${R}`],
    ["secret / key / signature", "x?secret=a&key=b&signature=c", `x?secret=${R}&key=${R}&signature=${R}`],
    ["session*", "x?sessionId=a&session_token=b", `x?sessionId=${R}&session_token=${R}`],
    ["hash fragment", "https://a.example.com/#access_token=a&token_type=bearer", `https://a.example.com/#access_token=${R}&token_type=${R}`],
    ["query inside hash route", "https://a.example.com/#/login?token=a&b=1", `https://a.example.com/#/login?token=${R}&b=1`],
    ["percent-encoded name", "x?%74oken=a", `x?%74oken=${R}`],
  ])("masks %s", (_label, input, expected) => {
    expect(scrubUrlText(input)).toBe(expected);
  });

  it("keeps harmless parameters and plain text untouched", () => {
    expect(scrubUrlText("/list?page=2&sort=name:asc#top")).toBe("/list?page=2&sort=name:asc#top");
    expect(scrubUrlText("Issue #12 failed, a=b")).toBe("Issue #12 failed, a=b");
    expect(scrubUrlText("monkey?turkey=1")).toBe("monkey?turkey=1");
  });

  it("masks every occurrence inside free text and stack frames", () => {
    const stack = "Error\n    at f (https://a.example.com/a.js?v=1&token=A:1:2)\n    at g (https://a.example.com/b.js?token=B:3:4)";
    expect(scrubUrlText(stack)).toBe(
      `Error\n    at f (https://a.example.com/a.js?v=1&token=${R}:1:2)\n    at g (https://a.example.com/b.js?token=${R}:3:4)`,
    );
  });

  it("masks credentials in the authority part", () => {
    expect(scrubUrlText("fetch https://alice:hunter2@api.example.com/x failed")).toBe(`fetch https://alice:${R}@api.example.com/x failed`);
  });

  it("supports extra parameter names (case / separator insensitive) and a custom replacement", () => {
    expect(scrubUrlText("x?tenant_key=t&Tenant-Key=u&a=1", { extraParams: ["tenantKey"], replacement: "***" })).toBe(
      "x?tenant_key=***&Tenant-Key=***&a=1",
    );
  });

  it("does not choke on malformed percent encoding", () => {
    expect(scrubUrlText("x?%E0%A4%A=1&token=a")).toBe(`x?%E0%A4%A=1&token=${R}`);
  });
});

describe("scrubErrorReport", () => {
  it("cleans page, message, stack, componentStack, tags and nested host extensions without mutating the input", () => {
    const report = baseReport({
      page: "/cb?code=1",
      message: "GET /me?token=2",
      stack: "at https://a.example.com/a.js?token=3:1:1",
      componentStack: "at Page (https://a.example.com/p.js?sig=4:1:1)",
      tags: { next: "/login?redirect=/home&token=5" },
    });
    const extended = {
      ...report,
      url: "https://a.example.com/#access_token=6",
      referrer: "https://idp.example.com/auth?state=7&code=8",
      breadcrumbs: [{ type: "nav", url: "/x?password=9" }],
    };
    const out = scrubErrorReport(extended);
    expect(out.page).toBe(`/cb?code=${R}`);
    expect(out.message).toBe(`GET /me?token=${R}`);
    expect(out.stack).toBe(`at https://a.example.com/a.js?token=${R}:1:1`);
    expect(out.componentStack).toBe(`at Page (https://a.example.com/p.js?sig=${R}:1:1)`);
    expect(out.tags).toEqual({ next: `/login?redirect=/home&token=${R}` });
    expect(out.url).toBe(`https://a.example.com/#access_token=${R}`);
    expect(out.referrer).toBe(`https://idp.example.com/auth?state=${R}&code=${R}`);
    expect(out.breadcrumbs).toEqual([{ type: "nav", url: `/x?password=${R}` }]);
    expect(extended.page).toBe("/cb?code=1");
  });

  it("leaves enumerated fields and report identity alone", () => {
    const report = baseReport({ userAgent: "Mozilla/5.0 (a=b; token=x)", appVersion: "1.0.0?token=1", user: { id: "u1", name: "Alice" } });
    const out = scrubErrorReport(report);
    expect(out.userAgent).toBe(report.userAgent);
    expect(out.appVersion).toBe(report.appVersion);
    expect(out.user).toEqual({ id: "u1", name: "Alice" });
  });
});

describe("scrubUrlText · percent-encoded nested URLs", () => {
  it("scrubs a code hidden inside an encoded redirect parameter and keeps the rest", () => {
    const out = scrubUrlText("https://a.example.com/login?redirect=%2Fcb%3Fcode%3DXYZ%26tab%3D1&lang=zh");
    expect(out).not.toContain("XYZ");
    expect(decodeURIComponent(out)).toBe(`https://a.example.com/login?redirect=/cb?code=${R}&tab=1&lang=zh`);
  });

  it("handles double encoding and leaves harmless encoded values untouched", () => {
    expect(scrubUrlText("x?next=%252Fcb%253Ftoken%253DXYZ")).not.toContain("XYZ");
    expect(scrubUrlText("x?next=%2Flist%3Fpage%3D2")).toBe("x?next=%2Flist%3Fpage%3D2");
    expect(scrubUrlText("x?next=%E0%A4%A&a=1")).toBe("x?next=%E0%A4%A&a=1");
  });
});

describe("scrubErrorReport · values that are not plain strings or objects", () => {
  class Context {
    constructor(readonly url: string) {}
  }

  it("turns URL and Error values into scrubbed text and replaces other class instances", () => {
    const report = {
      ...baseReport(),
      link: new URL("https://a.example.com/cb?code=XYZ&x=1"),
      cause: new Error("GET /me?token=ABC failed"),
      ctx: new Context("https://a.example.com/?token=ABC"),
      map: new Map([["url", "/x?token=ABC"]]),
      when: new Date("2026-03-01T04:00:00.000Z"),
    };
    const out = scrubErrorReport(report);
    expect(out.link).toBe(`https://a.example.com/cb?code=${R}&x=1`);
    expect(out.cause).toBe(`Error: GET /me?token=${R} failed`);
    expect(out.ctx).toBe(R);
    expect(out.map).toBe(R);
    expect(out.when).toEqual(new Date("2026-03-01T04:00:00.000Z"));
    expect(JSON.stringify(out)).not.toMatch(/XYZ|ABC/);
  });

  it("replaces subtrees nested beyond the depth cap instead of passing them through", () => {
    let deep: unknown = { url: "/x?token=ABC" };
    for (let i = 0; i < 8; i += 1) deep = { child: deep };
    const out = scrubErrorReport({ ...baseReport(), extra: deep });
    expect(JSON.stringify(out)).not.toContain("ABC");
    expect(JSON.stringify(out)).toContain(R);
  });
});
