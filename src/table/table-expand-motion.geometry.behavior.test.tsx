// @vitest-environment node
/**
 * 真实 Chromium 几何与逐帧采样验收测试(双宽度):
 * 1. 树形行、明细行与 TableCards 在展开与收起双向按 16ms 帧刻度采样真实 WAAPI 动画:
 *    首帧与点击前起位连续(≤ 1px)、rowTop 与 afterTop 均有严格中间帧且单调无回跳、终位与减少动态一致且无内联样式;
 * 2. 横向滚动(scrollLeft 0 ↔ 180)验证中间列确实滚动 180px、左右 sticky 列真钉边(≤ 1px),且动效每帧保持 scrollLeft 与钉边;
 * 3. 嵌套表格:外层盒高动画进行中(48ms)展开内层,外层盒高重定目标并平滑抵达与减少动态一致的合并终高,不裁剪;
 * 4. 快速双击:中途(40ms)反转从当前视觉位置出发不回跳、最终与减少动态一致。
 */
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { measureInBrowser, type BrowserPage } from "../browser-test-utils.mjs";

const TABLE_CSS = readFileSync(resolve(import.meta.dirname, "table.css"), "utf8");
const THEME_CSS = readFileSync(resolve(import.meta.dirname, "../theme.css"), "utf8");

const HARNESS_SRC = `
import React from "react";
import { createRoot } from "react-dom/client";
import { ClientTable, TableCards } from "./src/table/index";
import { MotionPolicy } from "./src/motion-policy";

const TREE = [
  {
    id: "a",
    name: "华东精工集团有限公司（含苏州、无锡、常州三家制造子公司及配套物流公司）",
    owner: "王小明",
    region: "华东",
    children: [
      { id: "a1", name: "华东精工（苏州）精密制造有限公司 —— 自动化产线", owner: "张三", region: "华东" },
      { id: "a2", name: "华东精工（无锡）销售服务有限公司", owner: "赵磊", region: "华东" },
    ],
  },
  { id: "b", name: "星河物流股份有限公司（用于观测下方行在展开收起期间的逐帧位移）", owner: "陈静", region: "华南" },
  { id: "c", name: "青松医疗器械有限公司", owner: "李娜", region: "西南" },
];
const COLS = [
  { title: "客户名称", dataIndex: "name", key: "name", width: 280 },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 90 },
  { title: "区域", dataIndex: "region", key: "region", width: 80 },
];
const STICKY_COLS = [
  { title: "客户名称", dataIndex: "name", key: "name", width: 140, fixed: "left" },
  { title: "区域一", dataIndex: "region", key: "r1", width: 160 },
  { title: "区域二", dataIndex: "region", key: "r2", width: 160 },
  { title: "区域三", dataIndex: "region", key: "r3", width: 160 },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 110, fixed: "right" },
];
function InnerTable({ openAll = false }) {
  return <ClientTable testId="inner" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={openAll ? { defaultExpandedRowKeys: ["a"] } : {}} />;
}
function Scene({ mode, width, policy }) {
  let content;
  if (mode === "tree") {
    content = <div style={{ width }}><ClientTable testId="tbl" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} expandable={{}} /><div data-test-id="after-box" style={{ height: 32, background: "#eee" }}>after</div></div>;
  } else if (mode === "detail") {
    content = <div style={{ width }}><ClientTable testId="tbl" rowKey="id" mobile="table" columns={COLS} rows={TREE.map(({ id, name, owner, region }) => ({ id, name, owner, region }))} pagination={false} expandable={{ expandedRowRender: (r) => <div style={{ height: 72, padding: 8 }}>明细：{r.name}</div> }} /><div data-test-id="after-box" style={{ height: 32, background: "#eee" }}>after</div></div>;
  } else if (mode === "sticky") {
    content = <div style={{ width: 380 }}><ClientTable testId="tbl" rowKey="id" mobile="table" columns={STICKY_COLS} rows={TREE} pagination={false} scroll={{ x: 760 }} expandable={{}} /></div>;
  } else if (mode === "nested" || mode === "nested-retarget" || mode === "nested-open") {
    const outerRows = [{ id: "o1", name: "外层一行", owner: "甲", region: "华东" }, { id: "o2", name: "外层二行", owner: "乙", region: "华南" }];
    const def = mode === "nested-retarget" ? [] : ["o1"];
    content = <div style={{ width: 720 }}><ClientTable testId="outer" rowKey="id" mobile="table" columns={COLS} rows={outerRows} pagination={false} expandable={{ defaultExpandedRowKeys: def, expandedRowRender: () => <InnerTable openAll={mode === "nested-open"} /> }} /></div>;
  } else {
    content = <div style={{ width: 360 }}><TableCards testId="cards" rowKey="id" columns={COLS} rows={TREE} expandable={{}} /><div data-test-id="after-box" style={{ height: 32, background: "#eee" }}>after</div></div>;
  }
  return <MotionPolicy level={policy}>{content}</MotionPolicy>;
}
let root = null;
window.__mountScene = (mode, width, policy) => {
  if (root) root.unmount();
  root = createRoot(document.getElementById("root"));
  root.render(<Scene mode={mode} width={width} policy={policy} />);
};
`;

const EXTRA_CSS = [
  "*{box-sizing:border-box}body{margin:0;font-family:sans-serif;font-size:14px;line-height:20px}",
  ".ant-table-wrapper table{border-collapse:separate;border-spacing:0;width:100%}",
  ".ant-table-cell{padding:10px 12px;background:#fff;border-bottom:1px solid #e5e7eb;vertical-align:top}",
  ".ant-table-cell-fix-left,.ant-table-cell-fix-start{position:sticky;z-index:2;background:#fafafa}",
  ".ant-table-cell-fix-right,.ant-table-cell-fix-end{position:sticky;z-index:2;background:#fafafa}",
  ".ant-table-content{overflow-x:auto;overflow-y:hidden}",
  ".paper-card{background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:12px}",
  ".flex{display:flex}.flex-col{flex-direction:column}.gap-2{gap:8px}.m-0{margin:0}.p-0{padding:0}.list-none{list-style:none}",
].join("\n");

function buildHarnessHtml(): string {
  const result = buildSync({
    stdin: { contents: HARNESS_SRC, resolveDir: resolve(import.meta.dirname, "../.."), loader: "tsx" },
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    jsx: "automatic",
  });
  return `<!doctype html><html><head><style>${THEME_CSS}\n${TABLE_CSS}\n${EXTRA_CSS}</style></head><body><div id="root"></div><script>${result.outputFiles[0]!.text}</script></body></html>`;
}

interface FrameSample { t: number; rowTop: number; boxHeight: number; afterTop: number; }
interface ToggleResult {
  rowAHeight: number;
  initialTop: number;
  initialAfterTop: number;
  openFrames: FrameSample[];
  openTop: number;
  openAfterTop: number;
  openBox: number;
  openStyle: string | null;
  closeFrames: FrameSample[];
  closedTop: number;
  closedAfterTop: number;
  closedBox: number;
  closedStyle: string | null;
}

/** 校验单条轨迹(rowTop 或 afterTop):首帧连续(≤1px)、有 ≥4 个严格中间帧、单调不回跳、单帧步长受限。 */
function assertTrack(frames: FrameSample[], pick: (f: FrameSample) => number, start: number, end: number, label: string): void {
  const total = Math.abs(end - start);
  expect(total, `${label}: expected non-zero travel`).toBeGreaterThan(20);
  expect(Math.abs(pick(frames[0]!) - start), `${label}: frame-0 jump`).toBeLessThanOrEqual(1);
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  expect(frames.filter((f) => pick(f) > lo + 1 && pick(f) < hi - 1).length, `${label}: intermediate frames`).toBeGreaterThanOrEqual(4);
  const dir = Math.sign(end - start);
  for (let i = 1; i < frames.length; i++) {
    const step = pick(frames[i]!) - pick(frames[i - 1]!);
    expect(step * dir, `${label}: backward jump at frame ${i}`).toBeGreaterThanOrEqual(-0.5);
    const dt = Math.max(16, frames[i]!.t - frames[i - 1]!.t);
    expect(Math.abs(step), `${label}: frame ${i} step`).toBeLessThanOrEqual(Math.min(0.6, (6.25 * dt) / 200) * total + 2);
  }
}

function assertMatchesRef(run: ToggleResult, ref: ToggleResult, label: string): void {
  assertTrack(run.openFrames, (f) => f.rowTop, run.initialTop, run.openTop, `${label} open rowTop`);
  assertTrack(run.openFrames, (f) => f.afterTop, run.initialAfterTop, run.openAfterTop, `${label} open afterTop`);
  assertTrack(run.closeFrames, (f) => f.rowTop, run.openTop, run.closedTop, `${label} close rowTop`);
  assertTrack(run.closeFrames, (f) => f.afterTop, run.openAfterTop, run.closedAfterTop, `${label} close afterTop`);
  expect(Math.abs(run.openTop - ref.openTop), `${label} openTop`).toBeLessThanOrEqual(1);
  expect(Math.abs(run.openAfterTop - ref.openAfterTop), `${label} openAfterTop`).toBeLessThanOrEqual(1);
  expect(Math.abs(run.openBox - ref.openBox), `${label} openBox`).toBeLessThanOrEqual(1);
  expect(Math.abs(run.closedTop - ref.closedTop), `${label} closedTop`).toBeLessThanOrEqual(1);
  expect(Math.abs(run.closedAfterTop - ref.closedAfterTop), `${label} closedAfterTop`).toBeLessThanOrEqual(1);
  expect(Math.abs(run.closedBox - ref.closedBox), `${label} closedBox`).toBeLessThanOrEqual(1);
  expect(run.openStyle).toBeNull();
  expect(run.closedStyle).toBeNull();
}

function evalToggles(page: BrowserPage) {
  return page.evaluate(async () => {
    const w = window as unknown as { __mountScene: (m: string, width: number, p: string) => void };
    const raf = () => new Promise<number>((r) => requestAnimationFrame(r));
    const TICKS = [0, 16, 32, 48, 64, 96, 128, 160, 200];
    const runToggle = async (m: string, width: number, p: string, isCards = false): Promise<ToggleResult> => {
      w.__mountScene(m, width, p);
      await raf();
      await raf();
      const rowA = () => document.querySelector<HTMLElement>(isCards ? "[data-test-id='cards-cards-card'][data-row-key='a']" : "tr[data-row-key='a']")!;
      const rowB = () => document.querySelector<HTMLElement>(isCards ? "[data-test-id='cards-cards-card'][data-row-key='b']" : "tr[data-row-key='b']")!;
      const box = () => document.querySelector<HTMLElement>(isCards ? "[data-part='cards-body'] ul" : ".ant-table-content")!;
      const after = () => document.querySelector<HTMLElement>("[data-test-id='after-box']")!;
      const toggleA = () => rowA().querySelector<HTMLElement>("[data-part='expand-toggle']")!;
      const sample = async () => {
        toggleA().click();
        await Promise.resolve();
        await Promise.resolve();
        const anims = [...rowB().getAnimations(), ...box().getAnimations()];
        for (const a of anims) a.pause();
        const out: FrameSample[] = [];
        for (const t of TICKS) {
          for (const a of anims) a.currentTime = t;
          out.push({ t, rowTop: rowB().getBoundingClientRect().top, boxHeight: box().getBoundingClientRect().height, afterTop: after().getBoundingClientRect().top });
        }
        for (const a of anims) a.finish();
        await raf();
        return out;
      };
      const rowAHeight = rowA().getBoundingClientRect().height;
      const initialTop = rowB().getBoundingClientRect().top;
      const initialAfterTop = after().getBoundingClientRect().top;
      const openFrames = await sample();
      const openTop = rowB().getBoundingClientRect().top;
      const openAfterTop = after().getBoundingClientRect().top;
      const openBox = box().getBoundingClientRect().height;
      const openStyle = rowB().getAttribute("style");
      const closeFrames = await sample();
      const closedTop = rowB().getBoundingClientRect().top;
      const closedAfterTop = after().getBoundingClientRect().top;
      const closedBox = box().getBoundingClientRect().height;
      const closedStyle = rowB().getAttribute("style");
      return { rowAHeight, initialTop, initialAfterTop, openFrames, openTop, openAfterTop, openBox, openStyle, closeFrames, closedTop, closedAfterTop, closedBox, closedStyle };
    };
    return {
      wide: await runToggle("tree", 900, "default"),
      wideStatic: await runToggle("tree", 900, "none"),
      narrow: await runToggle("tree", 360, "default"),
      narrowStatic: await runToggle("tree", 360, "none"),
      detail: await runToggle("detail", 640, "default"),
      detailStatic: await runToggle("detail", 640, "none"),
      cards: await runToggle("cards", 360, "default", true),
      cardsStatic: await runToggle("cards", 360, "none", true),
    };
  });
}

function evalSticky(page: BrowserPage) {
  return page.evaluate(async () => {
    const w = window as unknown as { __mountScene: (m: string, width: number, p: string) => void };
    const raf = () => new Promise<number>((r) => requestAnimationFrame(r));
    w.__mountScene("sticky", 380, "default");
    await raf();
    await raf();
    const sBox = document.querySelector<HTMLElement>(".ant-table-content")!;
    const sRect = sBox.getBoundingClientRect();
    const rowB = () => document.querySelector<HTMLElement>("tr[data-row-key='b']")!;
    const leftCell = () => rowB().querySelector<HTMLElement>("td:first-child")!;
    const midCell = () => rowB().querySelector<HTMLElement>("td:nth-child(2)")!;
    const rightCell = () => rowB().querySelector<HTMLElement>("td:last-child")!;
    const at0 = { leftPin: Math.abs(leftCell().getBoundingClientRect().left - sRect.left), rightPin: Math.abs(rightCell().getBoundingClientRect().right - sRect.right), midLeft: midCell().getBoundingClientRect().left };
    sBox.scrollLeft = 180;
    await raf();
    const at180 = { leftPin: Math.abs(leftCell().getBoundingClientRect().left - sRect.left), rightPin: Math.abs(rightCell().getBoundingClientRect().right - sRect.right), midLeft: midCell().getBoundingClientRect().left };
    const startTop = rowB().getBoundingClientRect().top;
    document.querySelector<HTMLElement>("tr[data-row-key='a'] [data-part='expand-toggle']")!.click();
    await Promise.resolve();
    await Promise.resolve();
    const anims = [...rowB().getAnimations(), ...sBox.getAnimations()];
    for (const a of anims) a.pause();
    const samples: Array<{ scrollLeft: number; leftPin: number; rightPin: number; top: number }> = [];
    for (const t of [0, 16, 48, 96, 144, 200]) {
      for (const a of anims) a.currentTime = t;
      samples.push({
        scrollLeft: sBox.scrollLeft,
        leftPin: Math.abs(leftCell().getBoundingClientRect().left - sRect.left),
        rightPin: Math.abs(rightCell().getBoundingClientRect().right - sRect.right),
        top: rowB().getBoundingClientRect().top,
      });
    }
    for (const a of anims) a.finish();
    return { at0, at180, startTop, endTop: rowB().getBoundingClientRect().top, samples };
  });
}

function evalNestedRetarget(page: BrowserPage) {
  return page.evaluate(async () => {
    const w = window as unknown as { __mountScene: (m: string, width: number, p: string) => void };
    const raf = () => new Promise<number>((r) => requestAnimationFrame(r));
    w.__mountScene("nested-open", 720, "none");
    await raf();
    await raf();
    const outerBoxOf = () => document.querySelector<HTMLElement>("[data-test-id='outer'] .ant-table-content")!;
    const staticCombinedHeight = outerBoxOf().getBoundingClientRect().height;

    w.__mountScene("nested-retarget", 720, "default");
    await raf();
    await raf();
    const startOuterH = outerBoxOf().getBoundingClientRect().height;
    document.querySelector<HTMLElement>("[data-test-id='outer'] tr[data-row-key='o1'] [data-part='expand-toggle']")!.click();
    await Promise.resolve();
    await Promise.resolve();
    for (const a of outerBoxOf().getAnimations()) { a.pause(); a.currentTime = 48; }
    const midOuterH = outerBoxOf().getBoundingClientRect().height;
    document.querySelector<HTMLElement>("[data-test-id='inner'] tr[data-row-key='a'] [data-part='expand-toggle']")!.click();
    await Promise.resolve();
    await Promise.resolve();
    const innerBox = () => document.querySelector<HTMLElement>("[data-test-id='inner'] .ant-table-content")!;
    const retargetAnims = [...outerBoxOf().getAnimations(), ...innerBox().getAnimations()];
    for (const a of retargetAnims) a.pause();
    const retargetHeights: number[] = [];
    for (const t of [0, 16, 48, 96, 144, 200]) {
      for (const a of retargetAnims) a.currentTime = t;
      retargetHeights.push(outerBoxOf().getBoundingClientRect().height);
    }
    for (const a of retargetAnims) a.finish();
    await raf();
    return { startOuterH, midOuterH, staticCombinedHeight, finalOuterH: outerBoxOf().getBoundingClientRect().height, retargetHeights };
  });
}

function evalRapidToggle(page: BrowserPage) {
  return page.evaluate(async () => {
    const w = window as unknown as { __mountScene: (m: string, width: number, p: string) => void };
    const raf = () => new Promise<number>((r) => requestAnimationFrame(r));
    w.__mountScene("tree", 720, "default");
    await raf();
    await raf();
    const rRowB = () => document.querySelector<HTMLElement>("tr[data-row-key='b']")!;
    const rBox = () => document.querySelector<HTMLElement>(".ant-table-content")!;
    const rToggle = () => document.querySelector<HTMLElement>("tr[data-row-key='a'] [data-part='expand-toggle']")!;
    const closedTop = rRowB().getBoundingClientRect().top;
    rToggle().click();
    await Promise.resolve();
    await Promise.resolve();
    for (const a of [...rRowB().getAnimations(), ...rBox().getAnimations()]) { a.pause(); a.currentTime = 40; }
    const midTop = rRowB().getBoundingClientRect().top;
    rToggle().click();
    await Promise.resolve();
    await Promise.resolve();
    const secondAnims = [...rRowB().getAnimations(), ...rBox().getAnimations()];
    for (const a of secondAnims) a.pause();
    const backFrames: number[] = [];
    for (const t of [0, 16, 48, 96, 144, 200]) {
      for (const a of secondAnims) a.currentTime = t;
      backFrames.push(rRowB().getBoundingClientRect().top);
    }
    for (const a of secondAnims) a.finish();
    await raf();
    return { closedTop, midTop, finalTop: rRowB().getBoundingClientRect().top, backFrames, inlineStyle: rRowB().getAttribute("style") };
  });
}

function assertStickyAndRetarget(
  sticky: Awaited<ReturnType<typeof evalSticky>>,
  retarget: Awaited<ReturnType<typeof evalNestedRetarget>>,
  rapid: Awaited<ReturnType<typeof evalRapidToggle>>,
): void {
  expect(Math.abs(sticky.at0.midLeft - sticky.at180.midLeft - 180)).toBeLessThanOrEqual(2);
  expect(sticky.at0.leftPin).toBeLessThanOrEqual(1);
  expect(sticky.at0.rightPin).toBeLessThanOrEqual(1);
  expect(sticky.at180.leftPin).toBeLessThanOrEqual(1);
  expect(sticky.at180.rightPin).toBeLessThanOrEqual(1);
  expect(sticky.samples.length).toBe(6);
  for (const s of sticky.samples) {
    expect(s.scrollLeft).toBe(180);
    expect(s.leftPin).toBeLessThanOrEqual(1);
    expect(s.rightPin).toBeLessThanOrEqual(1);
  }
  expect(sticky.samples.some((s) => s.top > sticky.startTop + 1 && s.top < sticky.endTop - 1)).toBe(true);

  expect(retarget.midOuterH).toBeGreaterThan(retarget.startOuterH + 10);
  expect(Math.abs(retarget.retargetHeights[0]! - retarget.midOuterH)).toBeLessThanOrEqual(2);
  expect(retarget.retargetHeights.some((h) => h > retarget.midOuterH + 10 && h < retarget.staticCombinedHeight - 10)).toBe(true);
  expect(Math.abs(retarget.retargetHeights[retarget.retargetHeights.length - 1]! - retarget.staticCombinedHeight)).toBeLessThanOrEqual(2);
  expect(Math.abs(retarget.finalOuterH - retarget.staticCombinedHeight)).toBeLessThanOrEqual(1);

  expect(rapid.midTop).toBeGreaterThan(rapid.closedTop + 5);
  expect(Math.abs(rapid.backFrames[0]! - rapid.midTop)).toBeLessThanOrEqual(1);
  expect(rapid.backFrames.some((y) => y > rapid.closedTop + 1 && y < rapid.midTop - 1)).toBe(true);
  expect(Math.abs(rapid.finalTop - rapid.closedTop)).toBeLessThanOrEqual(1);
  expect(rapid.inlineStyle).toBeNull();
}

describe("Chromium 逐帧几何验收(双宽度、明细行、固定列、嵌套重定、快速双击、TableCards)", () => {
  it("全场景首帧连续、rowTop 与 afterTop 平滑推进、固定列真钉边、嵌套重定不裁剪、无内联样式", async () => {
    const res = await measureInBrowser(
      buildHarnessHtml(),
      async (page) => ({ ...(await evalToggles(page)), sticky: await evalSticky(page), retarget: await evalNestedRetarget(page), rapid: await evalRapidToggle(page) }),
      { width: 960, height: 800 },
    );
    expect(res.narrow.rowAHeight).toBeGreaterThan(res.wide.rowAHeight);
    assertMatchesRef(res.wide, res.wideStatic, "wide tree");
    assertMatchesRef(res.narrow, res.narrowStatic, "narrow tree");
    assertMatchesRef(res.detail, res.detailStatic, "detail");
    assertMatchesRef(res.cards, res.cardsStatic, "cards");
    assertStickyAndRetarget(res.sticky, res.retarget, res.rapid);
  }, 45_000);
});
