// @vitest-environment happy-dom
/**
 * 用户风险:后台采集 / 翻译跑了几小时,页面上只有一个百分比或干脆没有进度,看不出卡在哪一步、还要多久、为什么停了。
 * 钉住 ProgressList:每行是 progressbar(valuenow / max + 含计数与剩余时间的读屏名),计数等宽数字,
 * 剩余时间是约数(从不显示秒数),状态是圆点 + 纯文字(不是徽标),总体行在前,只给用到的列,操作槽在进度条语义之外,英文目录。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { ProgressList, type ProgressListItem } from "./progress-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NBSP = / /g;
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(NBSP, " ");
const attr = (el: Element | null | undefined, name: string) => (el?.getAttribute(name) ?? "").replace(NBSP, " ");

const ITEMS: ProgressListItem[] = [
  { key: "list", label: "清单", done: 12480, total: 12480, status: "done" },
  { key: "ocr", label: "全文·OCR", done: 3120, total: 12480, rate: { value: 1250, unit: "篇/小时" }, etaSeconds: 3 * 3600 + 200, status: "running" },
  { key: "translate", label: "翻译", done: 860, total: 12480, etaSeconds: 2 * 86400, status: "paused", reason: "每日配额已用完", hint: "次日 00:00 自动继续" },
  { key: "index", label: "索引", done: 0, total: null, status: "waiting" },
];

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function row(key: string): HTMLElement {
  return byTestId(view!.host, `pl-row-${key}`);
}

function bar(key: string): HTMLElement {
  return row(key).querySelector<HTMLElement>('[role="progressbar"]')!;
}

describe("ProgressList", () => {
  it("each row is a progressbar with valuenow / max and a name that carries counts, rate, ETA and status", async () => {
    view = await mount(<ProgressList items={ITEMS} testId="pl" />);
    const ocr = bar("ocr");
    expect(ocr.getAttribute("aria-valuenow")).toBe("3120");
    expect(ocr.getAttribute("aria-valuemax")).toBe("12480");
    expect(ocr.getAttribute("aria-valuemin")).toBe("0");
    expect(attr(ocr, "aria-label")).toBe("全文·OCR：已完成 3,120 / 12,480（25%），1,250 篇/小时，剩余约 3 小时，进行中");
    expect(attr(ocr, "aria-valuetext")).toBe("已完成 3,120 / 12,480（25%）");
    expect(view.host.querySelectorAll('[role="progressbar"]')).toHaveLength(ITEMS.length);
  });

  it("renders counts in tabular numbers and ETA as an approximate duration, never raw seconds", async () => {
    view = await mount(<ProgressList items={ITEMS} testId="pl" />);
    const counts = row("ocr").querySelector('[data-part="counts"]');
    expect(text(counts)).toBe("3,120 / 12,480");
    expect(counts?.className).toContain("tabular-nums");
    expect(text(row("ocr").querySelector('[data-part="eta"]'))).toBe("剩余约 3 小时");
    expect(text(row("translate").querySelector('[data-part="eta"]'))).toBe("剩余约 2 天");
    expect(view.host.textContent).not.toMatch(/\d+\s*秒/);
    // 已完成的行不估剩余时间
    expect(text(row("list").querySelector('[data-part="eta"]'))).toBe("");
  });

  it("shows status as a dot plus plain text (with reason), not a badge", async () => {
    view = await mount(<ProgressList items={ITEMS} testId="pl" />);
    const status = row("translate").querySelector<HTMLElement>('[data-part="status"]')!;
    expect(text(status)).toBe("已暂停 · 每日配额已用完");
    expect(status.querySelector('[data-part="status-dot"]')?.getAttribute("data-tone")).toBe("warning");
    expect(view.host.querySelector('[data-part="badge"], [data-part="status-badge"]')).toBeNull();
    expect(row("ocr").querySelector('[data-part="status-dot"]')?.getAttribute("data-tone")).toBe("progress");
  });

  it("unknown total: no valuenow / max, open count, empty track, no ETA", async () => {
    view = await mount(<ProgressList items={[{ key: "list", label: "清单", done: 3400, total: null, etaSeconds: 600, status: "running" }]} testId="pl" />);
    const el = bar("list");
    expect(el.hasAttribute("aria-valuenow")).toBe(false);
    expect(el.hasAttribute("aria-valuemax")).toBe(false);
    expect(text(row("list").querySelector('[data-part="counts"]'))).toBe("已处理 3,400");
    expect(row("list").querySelector<HTMLElement>('[data-part="segment"]')?.style.width).toBe("0%");
    expect(row("list").querySelector('[data-part="eta"]')).toBeNull();
  });

  it("puts the summary row first and only reserves columns some row uses", async () => {
    view = await mount(<ProgressList items={[{ key: "a", label: "详情", done: 5, total: 10 }]} summary={{ label: "总体", done: 5, total: 10 }} testId="pl" />);
    const rows = [...view.host.querySelectorAll("li")];
    expect(rows[0]?.dataset.part).toBe("progress-list-summary");
    expect(rows[1]?.dataset.part).toBe("progress-list-row");
    for (const part of ["rate", "eta", "status", "action"]) expect(view.host.querySelector(`[data-part="${part}"]`)).toBeNull();
    const cols = view.host.querySelector<HTMLElement>("ul")!.style.getPropertyValue("--progress-list-cols");
    expect(cols).toBe("fit-content(14rem) minmax(8rem, 24rem) max-content");
    expect(view.host.querySelector('[data-part="track"]')?.className).toContain("h-1.5");
  });

  it("keeps the action slot outside the progressbar and links the hint via aria-describedby", async () => {
    const items: ProgressListItem[] = [{ ...ITEMS[2]!, action: <button type="button">继续</button> }];
    view = await mount(<ProgressList items={items} testId="pl" />);
    const action = byTestId(view.host, "pl-row-translate-action");
    expect(action.querySelector("button")).not.toBeNull();
    expect(bar("translate").contains(action)).toBe(false);
    const hintId = bar("translate").getAttribute("aria-describedby");
    expect(hintId && view.host.querySelector(`[id="${hintId}"]`)?.textContent).toBe("次日 00:00 自动继续");
  });

  it("uses host segments on the track and switches bar size with size", async () => {
    const segments = [
      { key: "ok", value: 60, tone: "success" as const, label: "成功 60" },
      { key: "skip", value: 10, tone: "neutral" as const, label: "跳过 10" },
      { key: "fail", value: 5, tone: "danger" as const, label: "失败 5" },
    ];
    view = await mount(<ProgressList size="sm" items={[{ key: "pdf", label: "PDF", done: 75, total: 100, segments }]} testId="pl" />);
    const segs = [...row("pdf").querySelectorAll<HTMLElement>('[data-part="segment"]')];
    expect(segs.map((s) => s.dataset.tone)).toEqual(["success", "neutral", "danger"]);
    expect(segs[0]?.style.width).toBe("60%");
    expect(row("pdf").querySelector('[data-part="track"]')?.className).toContain("h-0.5");
    expect(row("pdf").className).toContain("text-caption");
  });

  it("follows UiLocaleProvider for the English catalog and overrides labels per key", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <ProgressList items={[ITEMS[1]!]} labels={{ list: "Pipeline" }} testId="pl" />
      </UiLocaleProvider>,
    );
    expect(view.host.querySelector("ul")?.getAttribute("aria-label")).toBe("Pipeline");
    expect(attr(bar("ocr"), "aria-label")).toBe("全文·OCR: 3,120 / 12,480 done (25%), 1,250 篇/小时, about 3 hours left, Running");
  });
});

describe("ProgressList 百分比与动画", () => {
  it("valueDisplay=percent:数值槽只显示百分比(向下取整、等宽数字),读屏名改成百分比,总数未知时留空", async () => {
    const items: ProgressListItem[] = [
      { key: "a", label: "上传", done: 37, total: 100, status: "running" },
      { key: "b", label: "近满", done: 999, total: 1000, status: "running" },
      { key: "c", label: "扫描", done: 0, total: null, status: "running", indeterminate: true },
    ];
    view = await mount(<ProgressList items={items} valueDisplay="percent" testId="pl" />);
    const counts = (key: string) => row(key).querySelector<HTMLElement>('[data-part="counts"]');
    expect(text(counts("a"))).toBe("37%");
    expect(counts("a")?.className).toContain("tabular-nums");
    expect(text(counts("b"))).toBe("99%");
    expect(text(counts("c"))).toBe("");
    expect(attr(bar("a"), "aria-label")).toBe("上传：已完成 37%，进行中");
    expect(attr(bar("a"), "aria-valuetext")).toBe("已完成 37%");
    expect(attr(bar("c"), "aria-label")).toBe("扫描：进行中");
  });

  it("valueDisplay 缺省仍是计数(原行为不变)", async () => {
    view = await mount(<ProgressList items={[ITEMS[1]!]} testId="pl" />);
    expect(text(row("ocr").querySelector('[data-part="counts"]'))).toBe("3,120 / 12,480");
  });

  it("英文目录的百分比读屏名", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <ProgressList items={[{ key: "a", label: "Upload", done: 5, total: 20 }]} valueDisplay="percent" testId="pl" />
      </UiLocaleProvider>,
    );
    expect(attr(bar("a"), "aria-label")).toBe("Upload: 25% done");
  });

  it("indeterminate 行:轨道有游动条、没有 aria-valuenow;总数未知且运行中自动不确定,indeterminate=false 可关", async () => {
    const items: ProgressListItem[] = [
      { key: "queued", label: "排队", done: 0, total: 100, status: "waiting", indeterminate: true },
      { key: "auto", label: "自动", done: 0, total: null, status: "running" },
      { key: "off", label: "关闭", done: 0, total: null, status: "running", indeterminate: false },
      { key: "idle", label: "待命", done: 0, total: null, status: "waiting" },
    ];
    installReducedMotion(false);
    view = await mount(<ProgressList items={items} testId="pl" />);
    const runner = (key: string) => row(key).querySelector('[data-part="indeterminate"]');
    expect(runner("queued")).not.toBeNull();
    expect(bar("queued").hasAttribute("aria-valuenow")).toBe(false);
    expect(runner("auto")).not.toBeNull();
    expect(runner("off")).toBeNull();
    expect(runner("idle")).toBeNull();
  });

  it("运行中且进度已知的行扫柔光;暂停 / 排队 / 已完成 / 不确定 / animateRunning=false / 减少动态时没有", async () => {
    const items: ProgressListItem[] = [
      { key: "run", label: "进行", done: 30, total: 100, status: "running" },
      { key: "pause", label: "暂停", done: 30, total: 100, status: "paused" },
      { key: "wait", label: "排队", done: 0, total: 100, status: "waiting" },
      { key: "done", label: "完成", done: 100, total: 100, status: "running" },
      { key: "unk", label: "未知", done: 0, total: null, status: "running" },
    ];
    installReducedMotion(false);
    view = await mount(<ProgressList items={items} testId="pl" />);
    const sheen = (key: string) => row(key).querySelector('[data-part="sheen"]');
    expect(sheen("run")).not.toBeNull();
    for (const key of ["pause", "wait", "done", "unk"]) expect(sheen(key)).toBeNull();
    await view.rerender(<ProgressList items={items} animateRunning={false} testId="pl" />);
    expect(sheen("run")).toBeNull();
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<ProgressList items={items} testId="pl" />);
    expect(sheen("run")).toBeNull();
  });

  it('tween="stream" 传到轨道:线性长补间', async () => {
    installReducedMotion(false);
    view = await mount(<ProgressList items={[{ key: "a", label: "上传", done: 20, total: 100, status: "running" }]} tween="stream" testId="pl" />);
    const seg = row("a").querySelector<HTMLElement>('[data-part="segment"]');
    expect(seg?.style.transition).toBe("transform 0.9s linear");
    expect(seg?.style.transform).toBe("translateX(0%) scaleX(0.2)");
  });

  it("indeterminate 行不报百分比:数值槽留空,读屏名与 aria-valuetext 都不带数值(总数已知也一样)", async () => {
    const items: ProgressListItem[] = [
      { key: "scan", label: "扫描", done: 99, total: 100, status: "running", indeterminate: true },
      { key: "wait", label: "排队", done: 0, total: null, status: "waiting", indeterminate: true },
    ];
    view = await mount(<ProgressList items={items} valueDisplay="percent" testId="pl" />);
    for (const key of ["scan", "wait"]) {
      expect(text(row(key).querySelector('[data-part="counts"]'))).toBe("");
      expect(bar(key).hasAttribute("aria-valuetext")).toBe(false);
      expect(bar(key).hasAttribute("aria-valuenow")).toBe(false);
    }
    expect(attr(bar("scan"), "aria-label")).toBe("扫描：进行中");
  });

  it("indeterminate 行在计数模式下也不带百分比", async () => {
    view = await mount(<ProgressList items={[{ key: "scan", label: "扫描", done: 40, total: 100, status: "running", indeterminate: true }]} testId="pl" />);
    expect(attr(bar("scan"), "aria-valuetext")).toBe("40 / 100");
  });
});
