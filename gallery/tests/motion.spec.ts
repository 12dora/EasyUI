import { expect, test, type Locator, type Page } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * 动效策略巡检(#/motion-policy):
 * 1. 页内切换(页签 / 刷新 / 变淡)不重挂外壳节点;
 * 2. 切换期间无布局偏移(layout-shift 累计 < 0.01,排除用户输入后 500ms 内的偏移);
 * 3. 刷新不重放入场:刷新前已在页面上的节点之后不再开始 easy-motion-enter;
 * 4. 档位「关闭」与 5. 系统减少动态:交互后不出现 easy-motion-enter / easy-motion-fade。
 * 入场开始事件经 init script 在捕获阶段记录(animationstart),比轮询 getAnimations 更不易漏掉短动画。
 */

const PAGE = "motion-policy";
const VIEWPORT = { width: 1440, height: 900 };
const PRE_ATTR = "data-motion-pre";

interface MotionStart {
  name: string;
  /** 动画目标在记录时是否已带「刷新前」标记。 */
  pre: boolean;
}

declare global {
  interface Window {
    __motionStarts?: MotionStart[];
  }
}

test.describe.configure({ mode: "parallel" });
test.use({ viewport: VIEWPORT });

function tid(page: Page, id: string): Locator {
  return page.locator(`[data-test-id="${id}"]`);
}

function tab(page: Page, name: string): Locator {
  return tid(page, "motion-tabs").getByRole("tab", { name });
}

/** 打开页面前装好 animationstart 记录器;reducedMotion 由各用例指定。 */
async function openMotionPage(page: Page, reducedMotion: "reduce" | "no-preference"): Promise<void> {
  await page.emulateMedia({ reducedMotion });
  await page.addInitScript((attr: string) => {
    window.__motionStarts = [];
    window.addEventListener(
      "animationstart",
      (event) => {
        const target = event.target;
        const pre = target instanceof Element && target.hasAttribute(attr);
        window.__motionStarts?.push({ name: event.animationName, pre });
      },
      true,
    );
  }, PRE_ATTR);
  await openStable(page, PAGE);
}

async function readStarts(page: Page): Promise<MotionStart[]> {
  return page.evaluate(() => window.__motionStarts ?? []);
}

async function clearStarts(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__motionStarts = [];
  });
}

/** 正在运行的 easy-motion-* 动画(返回可读的目标描述,失败信息里直接能看到是谁在动);onlyPre = 只数刷新前已标记的节点。 */
async function runningMotion(page: Page, names: readonly string[], onlyPre: boolean): Promise<string[]> {
  return page.evaluate(
    ({ names: wanted, onlyPre: pre, attr }) => {
      const describe = (el: Element | null): string => {
        if (!el) return "?";
        const scope = el.closest("[data-test-id]")?.getAttribute("data-test-id") ?? "";
        return `${el.getAttribute("data-part") ?? el.tagName.toLowerCase()} in ${scope}`;
      };
      return document
        .getAnimations()
        .filter((animation): animation is CSSAnimation => animation instanceof CSSAnimation && animation.playState === "running")
        .filter((animation) => wanted.includes(animation.animationName))
        .map((animation) => (animation.effect instanceof KeyframeEffect ? animation.effect.target : null))
        .filter((target) => !pre || (target instanceof Element && target.hasAttribute(attr)))
        .map((target) => describe(target));
    },
    { names, onlyPre, attr: PRE_ATTR },
  );
}

async function probe(locator: Locator): Promise<void> {
  await locator.evaluate((el: HTMLElement) => {
    el.dataset.probe = "1";
  });
}

async function readProbe(locator: Locator): Promise<string | undefined> {
  return locator.evaluate((el: HTMLElement) => el.dataset.probe);
}

/** 关闭档位 / 减少动态两条用例共用的一串交互。 */
async function exerciseEverything(page: Page): Promise<void> {
  await tid(page, "motion-region-refresh").click();
  await tid(page, "motion-region-switch").click();
  await settle(page);
  await tid(page, "motion-region-load").click();
  await settle(page);
  await tid(page, "motion-list-add").click();
  await tid(page, "motion-list-remove-t1").click();
  await tid(page, "motion-grid-filter").locator('[data-filter="east"]').click();
  await tid(page, "motion-grid-filter").locator('[data-filter="all"]').click();
  await tab(page, "明细").click();
  await tab(page, "概览").click();
  await tid(page, "motion-template-refresh").click();
  await settle(page);
}

async function expectNoMotion(page: Page): Promise<void> {
  const names = ["easy-motion-enter", "easy-motion-fade"];
  const started = (await readStarts(page)).filter((start) => names.includes(start.name));
  expect(started, "no easy-motion-* animation may start").toEqual([]);
  expect(await runningMotion(page, names, false)).toEqual([]);
}

test.describe("motion policy (motion allowed)", () => {
  test("in-page switches keep shell node identity", async ({ page }) => {
    await openMotionPage(page, "no-preference");
    const shells = [
      tid(page, "motion-template"),
      tid(page, "motion-tab-panel-overview"),
      tid(page, "motion-region").locator('[data-part="data-region-content"]'),
    ];
    for (const shell of shells) await probe(shell);

    await tab(page, "明细").click();
    await tab(page, "概览").click();
    await tid(page, "motion-template-refresh").click();
    await tid(page, "motion-region-refresh").click();
    await settle(page);
    await tid(page, "motion-region-switch").click();
    await settle(page);

    for (const shell of shells) expect(await readProbe(shell)).toBe("1");
  });

  test("switches cause no layout shift", async ({ page }) => {
    await openMotionPage(page, "no-preference");
    await page.evaluate(() => {
      const w = window as Window & { __cls?: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
          if (!shift.hadRecentInput) w.__cls = (w.__cls ?? 0) + shift.value;
        }
      }).observe({ type: "layout-shift", buffered: false });
    });

    await tab(page, "明细").click();
    await tab(page, "附件").click();
    await tab(page, "概览").click();
    await tid(page, "motion-template-refresh").click();
    await tid(page, "motion-region-refresh").click();
    await settle(page);
    await tid(page, "motion-region-switch").click();
    await settle(page);

    const cls = await page.evaluate(() => (window as Window & { __cls?: number }).__cls ?? 0);
    expect(cls).toBeLessThan(0.01);
  });

  test("refetch does not replay entry on existing nodes", async ({ page }) => {
    await openMotionPage(page, "no-preference");
    const initial = (await readStarts(page)).filter((start) => start.name === "easy-motion-enter");
    expect(initial.length, "first mount plays entry (guards against a vacuous pass)").toBeGreaterThan(0);
    // 首屏错峰入场(列表行带 delay)要先放完再打标记，否则延迟中的首播会被误记成「重放」。
    await expect.poll(() => runningMotion(page, ["easy-motion-enter"], false)).toEqual([]);

    await tid(page, "motion-demos").evaluate((root, attr) => {
      for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) el.setAttribute(attr, "");
    }, PRE_ATTR);
    await clearStarts(page);

    await tid(page, "motion-template-refresh").click();
    await tid(page, "motion-region-refresh").click();
    await settle(page);
    await tid(page, "motion-region-switch").click();
    await tab(page, "明细").click();
    await tab(page, "概览").click();
    expect(await runningMotion(page, ["easy-motion-enter"], true)).toEqual([]);
    await settle(page);

    const replays = (await readStarts(page)).filter((start) => start.pre && start.name === "easy-motion-enter");
    expect(replays, "pre-existing nodes must not replay easy-motion-enter").toEqual([]);
  });

  test("level none plays no motion", async ({ page }) => {
    await openMotionPage(page, "no-preference");
    await tid(page, "motion-level").locator('[data-level="none"]').click();
    await expect(tid(page, "motion-demos")).toHaveAttribute("data-level", "none");
    await settle(page);
    await clearStarts(page);

    await exerciseEverything(page);
    await expectNoMotion(page);
  });
});

test.describe("motion policy (reduced motion)", () => {
  test("prefers-reduced-motion plays no motion", async ({ page }) => {
    await openMotionPage(page, "reduce");
    await expect(tid(page, "motion-reduced")).toHaveAttribute("data-reduced", "true");
    await clearStarts(page);

    await exerciseEverything(page);
    await expectNoMotion(page);
  });
});
