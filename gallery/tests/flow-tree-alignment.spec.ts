import { expect, test } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

import { VIEWPORTS, TOLERANCE_PX, auditFlowTreeGeometry, expectFullJoinRailOnFork, zoomToPercent } from "./flow-tree-geometry";

/**
 * FlowTreeCanvas 几何不变量(陈列页 `#/flow-tree`):
 * - 1440 / 1024 / 390 下页面无横向滚动,100% 下 6 分支画布视口可横向滚动;
 * - 100% 与 50% 下分叉标签、卡片居中及分叉/汇合轨对齐(≤ 1px),终结分支与汇合轨保留 ≥ 16px 留白;
 * - 卡片有标题区,结束标记居中于主干与终结卡片下方,50% 下无可见「⊕」,「+ 分支」不与相邻分支或角标删除重叠;
 * - 1440 下设计器首次打开显示最外侧两条分支表头或处于 67%,大纲定位与适配画布及 25% 底部留白成立。
 */
for (const vp of VIEWPORTS) {
  test.describe(`flow-tree geometry @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("页面无横向滚动且 100% 下 6 分支画布视口可横向滚动", async ({ page }) => {
      await openStable(page, "flow-tree");
      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(pageOverflow).toBeLessThanOrEqual(TOLERANCE_PX);

      await zoomToPercent(page, "flow-tree-large-zoom", 100);
      const largeScroll = await page.evaluate(() => {
        const el = document.querySelector('[data-test-id="flow-tree-large-viewport"]');
        return el ? { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth } : null;
      });
      expect(largeScroll).not.toBeNull();
      expect(largeScroll!.scrollWidth).toBeGreaterThan(largeScroll!.clientWidth);
    });

    test("100% 与 50% 下分叉标签、卡片居中及分叉/汇合轨对齐(≤ 1px)", async ({ page }) => {
      await openStable(page, "flow-tree");
      await zoomToPercent(page, "flow-tree-editable-zoom", 100);
      expect(await auditFlowTreeGeometry(page, "flow-tree-editable")).toEqual([]);
      await expectFullJoinRailOnFork(page, "flow-tree-editable", "fork-cost");

      await zoomToPercent(page, "flow-tree-large-zoom", 100);
      expect(await auditFlowTreeGeometry(page, "flow-tree-large")).toEqual([]);
      await expectFullJoinRailOnFork(page, "flow-tree-large", "large-fork");

      await zoomToPercent(page, "flow-tree-parallel-zoom", 100);
      expect(await auditFlowTreeGeometry(page, "flow-tree-parallel")).toEqual([]);
      await expectFullJoinRailOnFork(page, "flow-tree-parallel", "par-fork");

      await zoomToPercent(page, "flow-tree-editable-zoom", 50);
      expect(await auditFlowTreeGeometry(page, "flow-tree-editable")).toEqual([]);
      await expectFullJoinRailOnFork(page, "flow-tree-editable", "fork-cost");
    });
  });
}

test.describe("flow-tree desktop 1440 fit & initial designer scale", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("适配画布后整个报修流程完整可见", async ({ page }) => {
    await openStable(page, "flow-tree");
    await page.locator('[data-test-id="flow-tree-editable-zoom-fit"]').click();
    await settle(page);

    const bounds = await page.evaluate(() => {
      const vp = document.querySelector('[data-test-id="flow-tree-editable-viewport"]');
      const root = document.querySelector('[data-test-id="flow-tree-editable"]');
      if (!vp || !root) return null;
      const vr = vp.getBoundingClientRect();
      const items = Array.from(
        root.querySelectorAll(
          '[data-part="flow-tree-card"], [data-part="flow-tree-fork-tag"], [data-part="flow-tree-branch-heading"], [data-part="flow-tree-end"]',
        ),
      );
      if (items.length === 0) return null;
      const rects = items.map((el) => el.getBoundingClientRect());
      return {
        leftGap: Math.min(...rects.map((r) => r.left)) - vr.left,
        rightGap: vr.right - Math.max(...rects.map((r) => r.right)),
        topGap: Math.min(...rects.map((r) => r.top)) - vr.top,
        bottomGap: vr.bottom - Math.max(...rects.map((r) => r.bottom)),
      };
    });

    expect(bounds).not.toBeNull();
    expect(bounds!.leftGap).toBeGreaterThanOrEqual(-TOLERANCE_PX);
    expect(bounds!.rightGap).toBeGreaterThanOrEqual(-TOLERANCE_PX);
    expect(bounds!.topGap).toBeGreaterThanOrEqual(-TOLERANCE_PX);
    expect(bounds!.bottomGap).toBeGreaterThanOrEqual(-TOLERANCE_PX);
  });

  test("全屏设计器首次打开显示最外侧两条分支表头或处于 67%", async ({ page }) => {
    await openStable(page, "flow-tree");
    await page.locator('[data-test-id="flow-tree-designer-open"]').click();
    await settle(page);

    const check = await page.evaluate(() => {
      const vp = document.querySelector('[data-test-id="flow-tree-workspace-canvas-viewport"]');
      const left = document.querySelector('[data-test-id="flow-tree-workspace-canvas"] [data-part="flow-tree-branch-heading"][data-item-id="br-high"]');
      const right = document.querySelector('[data-test-id="flow-tree-workspace-canvas"] [data-part="flow-tree-branch-heading"][data-item-id="br-other"]');
      const readout = document.querySelector('[data-test-id="flow-tree-workspace-canvas-zoom-zoom"]');
      if (!vp || !left || !right || !readout) return null;
      const vr = vp.getBoundingClientRect();
      const inside = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.left >= vr.left - 1 && r.right <= vr.right + 1 && r.top >= vr.top - 1 && r.bottom <= vr.bottom + 1;
      };
      return { percentText: readout.textContent?.trim() ?? "", bothOuterVisible: inside(left) && inside(right) };
    });

    expect(check).not.toBeNull();
    expect(check!.bothOuterVisible || check!.percentText === "67%").toBe(true);
  });
});
