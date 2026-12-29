import { expect, type Page } from "@playwright/test";

import { settle } from "@easy-enterprise/ui/testing/playwright";

/** 流程画布几何检查的共用量法:分叉、分支、横轨与卡片的中心和间距。 */
export const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "tablet-1024", width: 1024, height: 800 },
  { name: "phone-390", width: 390, height: 844 },
] as const;

export const TOLERANCE_PX = 1;

export interface ForkGeometryViolation {
  readonly forkId: string;
  readonly detail: string;
}

export interface RailRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface BranchMeasurement {
  readonly top: number;
  readonly midX: number;
  readonly headingMidX: number | null;
  readonly cardMidXs: readonly number[];
  readonly maxContentBottom: number;
}

export interface ForkMeasurement {
  readonly forkId: string;
  readonly forkMidX: number;
  readonly tagMidX: number | null;
  readonly branches: readonly BranchMeasurement[];
  readonly splitRail: RailRect | null;
  readonly joinRail: RailRect | null;
}

export const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE_PX;

export async function measureForks(page: Page, canvasTestId: string): Promise<ForkMeasurement[] | null> {
  return page.evaluate((rootId) => {
    const root = document.querySelector(`[data-test-id="${rootId}"]`);
    if (!root) return null;
    const midX = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    };
    const railRect = (el: Element | undefined): RailRect | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top };
    };
    const directIn = (owner: Element, part: string, ownerPart: string) =>
      Array.from(owner.querySelectorAll(`[data-part="${part}"]`)).filter(
        (el) => el.closest(`[data-part="${ownerPart}"]`) === owner,
      );

    return Array.from(root.querySelectorAll('[data-part="flow-tree-fork"]')).map((fork) => {
      const branches = Array.from(fork.querySelectorAll('[data-part="flow-tree-branch"]'))
        .filter((el) => el.parentElement?.closest('[data-part="flow-tree-fork"]') === fork)
        .map((branch) => {
          const heading = directIn(branch, "flow-tree-branch-heading", "flow-tree-branch")[0];
          const cards = directIn(branch, "flow-tree-card", "flow-tree-branch");
          const nested = directIn(branch, "flow-tree-fork", "flow-tree-branch");
          const ends = directIn(branch, "flow-tree-end", "flow-tree-branch");
          const bottoms = [heading, ...cards, ...nested, ...ends]
            .filter((el): el is Element => Boolean(el))
            .map((el) => el.getBoundingClientRect().bottom);
          return {
            top: branch.getBoundingClientRect().top,
            midX: midX(branch),
            headingMidX: heading ? midX(heading) : null,
            cardMidXs: cards.map(midX),
            maxContentBottom: bottoms.length > 0 ? Math.max(...bottoms) : -Infinity,
          };
        });
      const tag = directIn(fork, "flow-tree-fork-tag", "flow-tree-fork")[0];
      const splitRail = directIn(fork, "flow-tree-split-rail", "flow-tree-fork")[0];
      const joinRail = directIn(fork, "flow-tree-join-rail", "flow-tree-fork")[0];
      return {
        forkId: fork.getAttribute("data-fork-id") ?? "unknown",
        forkMidX: midX(fork),
        tagMidX: tag ? midX(tag) : null,
        branches,
        splitRail: railRect(splitRail),
        joinRail: railRect(joinRail),
      };
    });
  }, canvasTestId);
}

export function checkBranchAlignment(fork: ForkMeasurement, out: ForkGeometryViolation[]) {
  const tops = fork.branches.map((b) => b.top);
  const spread = Math.max(...tops) - Math.min(...tops);
  if (spread > TOLERANCE_PX) out.push({ forkId: fork.forkId, detail: `branch y spread ${spread.toFixed(1)}px` });
  for (const branch of fork.branches) {
    if (branch.headingMidX !== null && !near(branch.headingMidX, branch.midX)) {
      out.push({ forkId: fork.forkId, detail: `heading ${branch.headingMidX.toFixed(1)} != branch ${branch.midX.toFixed(1)}` });
    }
    const refMid = branch.headingMidX ?? branch.midX;
    for (const cardMid of branch.cardMidXs) {
      if (!near(cardMid, refMid)) out.push({ forkId: fork.forkId, detail: `card ${cardMid.toFixed(1)} != heading ${refMid.toFixed(1)}` });
    }
  }
}

export function checkRailAlignment(fork: ForkMeasurement, out: ForkGeometryViolation[]) {
  const centers = fork.branches.map((b) => b.midX);
  const firstCenter = centers[0]!;
  const lastCenter = centers[centers.length - 1]!;
  if (fork.splitRail && centers.length > 1) {
    const sr = fork.splitRail;
    if (!near(sr.left, firstCenter) || !near(sr.right, lastCenter)) {
      out.push({ forkId: fork.forkId, detail: `split rail [${sr.left.toFixed(1)}, ${sr.right.toFixed(1)}]` });
    }
  }
  if (!fork.joinRail) return;
  const jr = fork.joinRail;
  const maxBottom = Math.max(...fork.branches.map((b) => b.maxContentBottom));
  if (jr.top < maxBottom - TOLERANCE_PX) {
    out.push({ forkId: fork.forkId, detail: `join rail ${jr.top.toFixed(1)} above ${maxBottom.toFixed(1)}` });
  }
  const anchors = [...centers, fork.forkMidX];
  if (!anchors.some((x) => near(jr.left, x)) || !anchors.some((x) => near(jr.right, x))) {
    out.push({ forkId: fork.forkId, detail: `join rail [${jr.left.toFixed(1)}, ${jr.right.toFixed(1)}] unanchored` });
  }
}

export async function auditFlowTreeGeometry(page: Page, canvasTestId: string): Promise<ForkGeometryViolation[]> {
  const forks = await measureForks(page, canvasTestId);
  if (!forks) return [{ forkId: canvasTestId, detail: "missing canvas root" }];
  const violations: ForkGeometryViolation[] = [];
  for (const fork of forks) {
    if (fork.tagMidX === null) {
      violations.push({ forkId: fork.forkId, detail: "missing fork tag" });
      continue;
    }
    if (!near(fork.tagMidX, fork.forkMidX)) {
      violations.push({ forkId: fork.forkId, detail: `fork tag ${fork.tagMidX.toFixed(1)} != trunk ${fork.forkMidX.toFixed(1)}` });
    }
    if (fork.branches.length === 0) continue;
    checkBranchAlignment(fork, violations);
    checkRailAlignment(fork, violations);
  }
  return violations;
}

export async function expectFullJoinRailOnFork(page: Page, canvasTestId: string, forkId: string) {
  const result = await page.evaluate(
    ([rootId, targetForkId]) => {
      const fork = document.querySelector(`[data-test-id="${rootId}"] [data-part="flow-tree-fork"][data-fork-id="${targetForkId}"]`);
      if (!fork) return null;
      const branches = Array.from(fork.querySelectorAll('[data-part="flow-tree-branch"]')).filter(
        (el) => el.parentElement?.closest('[data-part="flow-tree-fork"]') === fork,
      );
      const joinRail = Array.from(fork.querySelectorAll('[data-part="flow-tree-join-rail"]')).find(
        (el) => el.closest('[data-part="flow-tree-fork"]') === fork,
      );
      if (!joinRail || branches.length < 2) return null;
      const midX = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.left + r.width / 2;
      };
      const jr = joinRail.getBoundingClientRect();
      return {
        leftDelta: Math.abs(jr.left - midX(branches[0]!)),
        rightDelta: Math.abs(jr.right - midX(branches[branches.length - 1]!)),
      };
    },
    [canvasTestId, forkId] as const,
  );
  expect(result, `join rail on ${forkId}`).not.toBeNull();
  expect(result!.leftDelta).toBeLessThanOrEqual(TOLERANCE_PX);
  expect(result!.rightDelta).toBeLessThanOrEqual(TOLERANCE_PX);
}

/** 将指定缩放栏调至目标百分比(支持从任意初始缩放向上或向下步进)。 */
export async function zoomToPercent(page: Page, zoomBarTestId: string, targetPercent: number) {
  const readout = page.locator(`[data-test-id="${zoomBarTestId}-zoom"]`);
  const zoomIn = page.locator(`[data-test-id="${zoomBarTestId}-zoom-in"]`);
  const zoomOut = page.locator(`[data-test-id="${zoomBarTestId}-zoom-out"]`);
  const targetText = `${targetPercent}%`;
  for (let i = 0; i < 12; i++) {
    const raw = (await readout.textContent())?.trim() ?? "";
    if (raw === targetText) break;
    const current = Number.parseInt(raw, 10);
    if (Number.isNaN(current)) break;
    await (current < targetPercent ? zoomIn : zoomOut).click();
  }
  await expect(readout).toHaveText(targetText);
  await settle(page);
}

export async function countVisibleInserts(page: Page, canvasTestId: string): Promise<number> {
  return page.evaluate((rootId) => {
    const root = document.querySelector(`[data-test-id="${rootId}"]`);
    if (!root) return -1;
    return Array.from(root.querySelectorAll('[data-part="flow-tree-insert"]')).filter((el) => {
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number.parseFloat(style.opacity) > 0 && r.width > 0 && r.height > 0;
    }).length;
  }, canvasTestId);
}
