// @vitest-environment happy-dom
/**
 * 用户风险:对齐巡检的视口矩阵漏了某个宽度 / 触屏档,或「core / full」编排把新不变量漏在某一档之外,宿主巡检假绿。
 * (几何不变量本身见 testing-playwright.invariants.behavior.test.ts。)
 */
import { describe, expect, it } from "vitest";

import {
  ALIGNMENT_VIEWPORTS,
  PHONE_MAX_WIDTH_PX,
  alignmentStorageSeed,
  alignmentViewportOptions,
  collectAlignmentViolations,
  type AuditPage,
} from "./index.mjs";
import { runSerialized } from "./forms-test-support";

describe("viewport matrix", () => {
  it("covers 1440 / 1024 rail / 1024 pinned / 720 / 600 touch / 390 with unique names", () => {
    expect(ALIGNMENT_VIEWPORTS.map((v) => v.name)).toEqual([
      "desktop-1440",
      "desktop-1024",
      "desktop-1024-pinned",
      "tablet-720",
      "phone-600",
      "mobile-390",
    ]);
    expect(ALIGNMENT_VIEWPORTS.filter((v) => v.audits === "full").map((v) => v.width)).toEqual([1440, 390]);
  });

  it("treats everything up to 767 as phone and only the 600 viewport as touch", () => {
    const phones = ALIGNMENT_VIEWPORTS.filter((v) => v.width <= PHONE_MAX_WIDTH_PX).map((v) => v.name);
    expect(phones).toEqual(["tablet-720", "phone-600", "mobile-390"]);
    expect(ALIGNMENT_VIEWPORTS.filter((v) => v.touch).map((v) => v.name)).toEqual(["phone-600"]);
  });

  it("derives context options and the pinned-sidebar storage seed from the descriptor", () => {
    const find = (name: string) => ALIGNMENT_VIEWPORTS.find((v) => v.name === name);
    const touch = find("phone-600");
    const pinned = find("desktop-1024-pinned");
    const plain = find("desktop-1440");
    if (!touch || !pinned || !plain) throw new Error("viewport missing");
    expect(alignmentViewportOptions(touch)).toEqual({ viewport: { width: 600, height: 900 }, hasTouch: true, isMobile: true });
    expect(alignmentViewportOptions(plain)).toEqual({ viewport: { width: 1440, height: 900 } });
    expect(alignmentStorageSeed(plain)).toEqual([]);
    expect(alignmentStorageSeed(pinned)).toEqual([["easyui.shell.sidebar", '{"narrow":false}']]);
  });
});

describe("collectAlignmentViolations matrix", () => {
  function countingPage(width: number): AuditPage & { evaluated: string[] } {
    const evaluated: string[] = [];
    return {
      evaluated,
      evaluate: async (fn, arg) => {
        evaluated.push((fn as { name: string }).name);
        return runSerialized(fn, arg);
      },
      waitForFunction: async () => undefined,
      goto: async () => undefined,
      locator: () => {
        throw new Error("unused");
      },
      viewportSize: () => ({ width, height: 900 }),
      clock: { setFixedTime: async () => undefined },
    };
  }

  it("runs the legacy audits only in full mode and the new invariants in both", async () => {
    const full = countingPage(1440);
    await collectAlignmentViolations(full);
    const core = countingPage(1024);
    await collectAlignmentViolations(core, { audits: "core" });
    expect(full.evaluated).toContain("auditCardRowsInPage");
    expect(core.evaluated).not.toContain("auditCardRowsInPage");
    for (const page of [full, core]) {
      expect(page.evaluated).toEqual(expect.arrayContaining(["installControlKit", "auditControlRowsInPage", "auditHeaderGapsInPage", "auditGuttersInPage", "auditHorizontalScrollInPage"]));
    }
  });

  it("adds the phone audits up to 767px in core mode", async () => {
    const tablet = countingPage(720);
    await collectAlignmentViolations(tablet, { audits: "core" });
    expect(tablet.evaluated).toContain("auditOverflowXInPage");
    const desktop = countingPage(1024);
    await collectAlignmentViolations(desktop, { audits: "core" });
    expect(desktop.evaluated).not.toContain("auditOverflowXInPage");
  });
});
