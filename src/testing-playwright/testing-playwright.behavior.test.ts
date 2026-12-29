// @vitest-environment happy-dom
/**
 * 用户风险:宿主拿 `@easy-enterprise/ui/testing/playwright` 做几何巡检时,工具箱没装就审计、
 * 手机项在桌面视口误跑(或手机视口漏跑)、页面稳定等待的调用顺序被改坏,会让巡检假绿或假红。
 * 这里用「直接在 happy-dom 里执行 page.evaluate 函数」的假 Page 验证编排与页内审计的基本行为
 * (happy-dom 不做布局,几何数值由陈列站的 Playwright 巡检负责)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ALIGNMENT_VIEWPORTS,
  DEFAULT_OPEN_TIMEOUT_MS,
  PHONE_MAX_WIDTH_PX,
  alignmentStorageSeed,
  auditCardChildrenInPage,
  auditTopbarFitInPage,
  collectAlignmentNotes,
  collectAlignmentViolations,
  expandFirstToggle,
  formatViolations,
  installKit,
  openStable,
  seedLocalStorage,
  type AlignKitWindow,
  type AuditLocator,
  type AuditPage,
  type InitScriptPage,
} from "./index.mjs";
import { runSerialized } from "./forms-test-support";

interface FakePage extends AuditPage, InitScriptPage {
  calls: string[];
  /** goto / waitFor 收到的选项,按调用顺序。 */
  gotoOptions: unknown[];
  waitForOptions: unknown[];
  /** addInitScript 登记的脚本;`runInitScripts` 模拟一次导航(在当前 happy-dom 里执行)。 */
  initScripts: Array<{ script: (arg: unknown) => void; arg: unknown }>;
  runInitScripts: () => void;
}

function fakeLocator(count: number, calls: string[], waitForOptions: unknown[]): AuditLocator {
  const locator: AuditLocator = {
    first: () => locator,
    count: async () => count,
    click: async () => void calls.push("click"),
    waitFor: async (options) => {
      calls.push("waitFor");
      waitForOptions.push(options);
    },
  };
  return locator;
}

/** evaluate 直接在当前 happy-dom 里执行;其余调用只记录。 */
function fakePage(options: { width?: number; toggles?: number; status?: number } = {}): FakePage {
  const calls: string[] = [];
  const gotoOptions: unknown[] = [];
  const waitForOptions: unknown[] = [];
  const initScripts: FakePage["initScripts"] = [];
  const { width = 1440, toggles = 0, status = 200 } = options;
  return {
    calls,
    gotoOptions,
    waitForOptions,
    initScripts,
    runInitScripts: () => initScripts.forEach(({ script, arg }) => script(arg)),
    addInitScript: async (script, arg) => {
      calls.push("addInitScript");
      initScripts.push({ script: script as (arg: unknown) => void, arg });
    },
    evaluate: async (fn, arg) => {
      if (typeof fn !== "function") throw new Error("expected a function");
      calls.push(`evaluate:${fn.name}`);
      return runSerialized(fn, arg);
    },
    waitForFunction: async () => void calls.push("waitForFunction"),
    goto: async (url, gotoArg) => {
      calls.push(`goto:${url}`);
      gotoOptions.push(gotoArg);
      return { status: () => status };
    },
    locator: (selector) => {
      calls.push(`locator:${selector}`);
      return fakeLocator(toggles, calls, waitForOptions);
    },
    viewportSize: () => ({ width, height: 900 }),
    clock: { setFixedTime: async () => void calls.push("setFixedTime") },
  };
}

// happy-dom 没有 document.fonts;openStable 会在页内等字体就绪,这里补一个已就绪的桩。
beforeEach(() => {
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
});

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
  vi.restoreAllMocks();
});

describe("viewport constants", () => {
  it("keeps the desktop and phone viewports first/last, with the phone one under the phone cap", () => {
    const names = ALIGNMENT_VIEWPORTS.map((v) => v.name);
    expect(names[0]).toBe("desktop-1440");
    expect(names.at(-1)).toBe("mobile-390");
    expect(ALIGNMENT_VIEWPORTS.at(-1)?.width).toBeLessThanOrEqual(PHONE_MAX_WIDTH_PX);
  });
});

describe("collectAlignmentViolations", () => {
  // 5 个安装(度量 / 控件 / 表单 / 表单版式 / 表格(0.49))+ 5 个版式审计(旧 4 + 横向滚动)+ 9 个几何不变量(0.8 起,含 0.37 card-stack-gap)
  // + 16 个表单 / 页面 / 表格不变量(0.34 起,含 0.39 repeatable-row-align / section-title-redundant;0.44 删 form-row-waste;
  // 0.45 加 form-lone-row / control-text-truncated / table-header-truncated / table-cell-overflow;0.46 加 table-cell-clipped-control;
  // 0.50 几何不变量加 stat-footer-bottom / fact-grid-gap(9 → 11),表单 / 页面类加 control-clipped / control-text-vertical(16 → 18);
  // 0.76 几何不变量加 page-header-facts(11 → 12);
  // 0.87 几何不变量加贴边列表内缩 list-flush-cell-inset / list-flush-body-text(同一个审计函数,12 → 13);
  // 0.104 几何不变量加小块网格同行等高 tile-grid-equal-height(13 → 14);
  // 0.51.1 表单类加 field-action-gap(18 → 19);block-title-gap(19 → 20);0.70 表单类去掉 settings-width(20 → 19);0.72 加 url-truncated(19 → 20);full 与 core 都跑,非手机项)
  // + 0.70 page-width(只在 ≥ 1024 的视口跑);手机项再加 4。
  const KIT_INSTALLS = ["installKit", "installControlKit", "installFormKit", "installFormLayoutKit", "installTableKit", "installPageWidthKit", "installPageWidthPages", "installPageWidthChecks"].map((name) => `evaluate:${name}`);
  const NARROW_EVALUATIONS = KIT_INSTALLS.length + 5 + 14 + 20;
  const DESKTOP_EVALUATIONS = NARROW_EVALUATIONS + 1;
  const PHONE_EVALUATIONS = NARROW_EVALUATIONS + 4;
  const evaluations = (page: FakePage) => page.calls.filter((c) => c.startsWith("evaluate:")).length;

  it("installs the kits once and runs only the layout audits and invariants on a desktop viewport", async () => {
    const page = fakePage({ width: 1440 });
    const violations = await collectAlignmentViolations(page);
    expect(violations).toEqual([]);
    expect(page.calls.slice(0, KIT_INSTALLS.length)).toEqual(KIT_INSTALLS);
    expect(evaluations(page)).toBe(DESKTOP_EVALUATIONS);
    expect((window as AlignKitWindow).__easyAlignKit?.controls).toBeDefined();
  });

  it("adds the 4 phone audits on a phone viewport (up to 767px) and lets options override the viewport guess", async () => {
    const phone = fakePage({ width: 390 });
    await collectAlignmentViolations(phone);
    expect(evaluations(phone)).toBe(PHONE_EVALUATIONS);

    const tablet = fakePage({ width: 720 });
    await collectAlignmentViolations(tablet);
    expect(evaluations(tablet)).toBe(PHONE_EVALUATIONS);

    const forcedOff = fakePage({ width: 390 });
    await collectAlignmentViolations(forcedOff, { phone: false });
    expect(evaluations(forcedOff)).toBe(NARROW_EVALUATIONS);

    const forcedOn = fakePage({ width: 1440 });
    await collectAlignmentViolations(forcedOn, { phone: true });
    expect(evaluations(forcedOn)).toBe(DESKTOP_EVALUATIONS + 4);
  });

  it("drops the 4 legacy audits in core mode", async () => {
    const core = fakePage({ width: 1024 });
    await collectAlignmentViolations(core, { audits: "core" });
    expect(evaluations(core)).toBe(DESKTOP_EVALUATIONS - 4);
  });

  it("collectAlignmentNotes installs the same kits and runs the 2 note audits (0.45), on any viewport", async () => {
    for (const width of [1440, 1024, 390]) {
      const page = fakePage({ width });
      expect(await collectAlignmentNotes(page)).toEqual([]);
      expect(page.calls.slice(0, KIT_INSTALLS.length)).toEqual(KIT_INSTALLS);
      expect(evaluations(page)).toBe(KIT_INSTALLS.length + 2);
    }
  });

  it("reports a data-child card that lacks a valid data-depth", async () => {
    document.body.innerHTML = '<div data-child="true" data-part="card"></div>';
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width: 100,
      height: 20,
      top: 0,
      left: 0,
      right: 100,
      bottom: 20,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    installKit(1);
    const violations = auditCardChildrenInPage({ indent: 16 });
    expect(violations.every((v) => v.rule === "card-child-indent")).toBe(true);
    expect(violations.some((v) => v.detail.includes("data-depth"))).toBe(true);
  });
});

describe("auditTopbarFitInPage", () => {
  it("reports a missing topbar instead of passing silently", () => {
    expect(auditTopbarFitInPage("nope").map((v) => v.detail)).toEqual(["topbar not found"]);
  });

  it("passes for a topbar whose brand and actions fit", () => {
    document.body.innerHTML =
      '<header data-test-id="bar"><div data-test-id="bar-brand"><div data-test-id="brand-title">示例 CRM</div></div><div data-test-id="bar-actions"><button>a</button></div></header>';
    expect(auditTopbarFitInPage("bar")).toEqual([]);
  });

  it("reports a brand slot without a visible title", () => {
    document.body.innerHTML = '<header data-test-id="bar"><div data-test-id="bar-brand">示例</div></header>';
    expect(auditTopbarFitInPage("bar").map((v) => v.detail)).toEqual(["no visible brand title"]);
  });
});

describe("openStable", () => {
  it("opens a gallery page id under /#/ and waits for the page marker after fixing the clock", async () => {
    const page = fakePage();
    await openStable(page, "card?break=footer");
    expect(page.calls.slice(0, 3)).toEqual(["setFixedTime", "goto:/#/card?break=footer", "locator:[data-gallery-page]"]);
  });

  it("opens a host path as-is, skips the page marker unless asked and can leave the clock alone", async () => {
    const page = fakePage();
    await openStable(page, "/app/orders", { fixedTime: null });
    expect(page.calls).not.toContain("setFixedTime");
    expect(page.calls).toContain("goto:/app/orders");
    expect(page.calls.some((c) => c.startsWith("locator:"))).toBe(false);

    const withMarker = fakePage();
    await openStable(withMarker, "/app/orders", { readySelector: "[data-test-id=orders]" });
    expect(withMarker.calls).toContain("locator:[data-test-id=orders]");
  });
});

describe("openStable error pages", () => {
  it("fails on an HTTP error page instead of auditing it", async () => {
    await expect(openStable(fakePage({ status: 500 }), "/app/orders")).rejects.toThrow("HTTP 500");
    await expect(openStable(fakePage({ status: 404 }), "card")).rejects.toThrow("HTTP 404");
  });
});

describe("openStable timeout", () => {
  it("keeps the 60 s goto timeout and the Playwright default for the ready wait when no timeout is given", async () => {
    const page = fakePage();
    await openStable(page, "card");
    expect(DEFAULT_OPEN_TIMEOUT_MS).toBe(60_000);
    expect(page.gotoOptions).toEqual([{ waitUntil: "networkidle", timeout: 60_000 }]);
    expect(page.waitForOptions).toEqual([{ state: "attached" }]);
  });

  it("applies an explicit timeout to both the navigation and the ready-selector wait", async () => {
    const page = fakePage();
    await openStable(page, "/app/orders", { readySelector: "[data-test-id=orders]", timeout: 180_000 });
    expect(page.gotoOptions).toEqual([{ waitUntil: "networkidle", timeout: 180_000 }]);
    expect(page.waitForOptions).toEqual([{ state: "attached", timeout: 180_000 }]);
  });
});

describe("seedLocalStorage", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());

  it("registers one init script that writes the entries, from a record or from [key, value] pairs", async () => {
    const fromRecord = fakePage();
    await seedLocalStorage(fromRecord, { "easyui.shell.sidebar": '{"narrow":false}', theme: "dark" });
    expect(fromRecord.initScripts).toHaveLength(1);
    fromRecord.runInitScripts();
    expect(window.localStorage.getItem("easyui.shell.sidebar")).toBe('{"narrow":false}');
    expect(window.localStorage.getItem("theme")).toBe("dark");

    window.localStorage.clear();
    const fromPairs = fakePage();
    await seedLocalStorage(fromPairs, ALIGNMENT_VIEWPORTS.filter((v) => v.sidebar === "pinned").flatMap(alignmentStorageSeed));
    fromPairs.runInitScripts();
    expect(window.localStorage.getItem("easyui.shell.sidebar")).toBe('{"narrow":false}');
  });

  it("is idempotent across navigations: running the init script again leaves the same values", async () => {
    const page = fakePage();
    await seedLocalStorage(page, { a: "1" });
    page.runInitScripts();
    page.runInitScripts();
    expect(window.localStorage.length).toBe(1);
    expect(window.localStorage.getItem("a")).toBe("1");
  });

  it("registers nothing for an empty seed", async () => {
    const page = fakePage();
    await seedLocalStorage(page, {});
    await seedLocalStorage(page, []);
    expect(page.calls).not.toContain("addInitScript");
  });

  it("skips documents of another origin when an origin is given, and applies on the matching one", async () => {
    const page = fakePage();
    await seedLocalStorage(page, { a: "1" }, { origin: "https://other.example.com" });
    page.runInitScripts();
    expect(window.localStorage.getItem("a")).toBeNull();

    const matching = fakePage();
    await seedLocalStorage(matching, { a: "1" }, { origin: window.location.origin });
    matching.runInitScripts();
    expect(window.localStorage.getItem("a")).toBe("1");
  });

  it("normalizes the origin on the Node side (trailing slash, path) and rejects an invalid one", async () => {
    const page = fakePage();
    await seedLocalStorage(page, { a: "1" }, { origin: `${window.location.origin}/some/path/` });
    page.runInitScripts();
    expect(window.localStorage.getItem("a")).toBe("1");

    await expect(seedLocalStorage(fakePage(), { a: "1" }, { origin: "not a url" })).rejects.toThrow(/invalid origin/);
  });

  it("overwrites existing keys by default but keeps them with onlyIfAbsent", async () => {
    window.localStorage.setItem("a", "app-value");
    const overwrite = fakePage();
    await seedLocalStorage(overwrite, { a: "seed", b: "seed" });
    overwrite.runInitScripts();
    expect(window.localStorage.getItem("a")).toBe("seed");

    window.localStorage.setItem("a", "app-value");
    window.localStorage.removeItem("b");
    const keep = fakePage();
    await seedLocalStorage(keep, { a: "seed", b: "seed" }, { onlyIfAbsent: true });
    keep.runInitScripts();
    expect(window.localStorage.getItem("a")).toBe("app-value");
    expect(window.localStorage.getItem("b")).toBe("seed");
    window.localStorage.setItem("b", "changed");
    keep.runInitScripts();
    expect(window.localStorage.getItem("b")).toBe("changed");
  });

  it("does not throw inside the page when storage is unavailable", async () => {
    const page = fakePage();
    await seedLocalStorage(page, { a: "1" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(() => page.runInitScripts()).not.toThrow();
  });
});

describe("expandFirstToggle", () => {
  it("clicks a collapsed toggle and reports it, or does nothing when there is none", async () => {
    const withToggle = fakePage({ toggles: 1 });
    expect(await expandFirstToggle(withToggle)).toBe(true);
    expect(withToggle.calls).toContain("click");

    const without = fakePage({ toggles: 0 });
    expect(await expandFirstToggle(without)).toBe(false);
    expect(without.calls).not.toContain("click");
  });
});

describe("formatViolations", () => {
  it("prints the viewport, optional role and one line per violation", () => {
    const text = formatViolations(
      { route: "/app", viewport: "mobile-390", role: "sales" },
      [{ rule: "overflow-x", selector: "body#0", delta: 12, detail: "scrollWidth 400 > clientWidth 390" }],
    );
    expect(text.split("\n")).toEqual([
      "[mobile-390] sales /app: 1 violation(s)",
      "  - overflow-x body#0 Δ=12.0px scrollWidth 400 > clientWidth 390",
    ]);
  });
});
