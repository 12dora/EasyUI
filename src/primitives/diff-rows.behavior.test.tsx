// @vitest-environment happy-dom
/**
 * 用户风险:审批人看不清改了什么 —— 原值只靠删除线(读屏念不出)、空值显示成空白、未改字段淹没改动。
 * 用 dl + del/ins + 读屏前缀;空值「—」;hideUnchanged 只留改动行。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TableDefaultsProvider } from "../table-defaults";
import { DiffRows, type DiffRow } from "./diff-rows";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const ROWS: DiffRow[] = [
  { key: "owner", label: "负责人", before: "张三", after: "王小明" },
  { key: "region", label: "区域", before: "华东", after: "华东" },
  { key: "note", label: "备注", before: null, after: "加急" },
];

describe("DiffRows", () => {
  it("dl 语义,改动行带 del / ins 与读屏前缀", async () => {
    view = await mount(<DiffRows rows={ROWS} testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.tagName).toBe("DL");
    const owner = byTestId(view.host, "d-row-owner");
    expect(owner.querySelector("dt")?.textContent).toBe("负责人");
    expect(owner.querySelector("del")?.textContent).toBe("张三");
    expect(owner.querySelector("ins")?.textContent).toBe("王小明");
    expect(owner.textContent).toContain("原值");
    expect(owner.textContent).toContain("新值");
  });

  it("空值显示「—」,未变更行只显示一次值", async () => {
    view = await mount(<DiffRows rows={ROWS} testId="d" />);
    expect(byTestId(view.host, "d-row-note").querySelector("del")?.textContent).toBe("—");
    const region = byTestId(view.host, "d-row-region");
    expect(region.getAttribute("data-changed")).toBe("false");
    expect(region.querySelector("del")).toBeNull();
    expect(region.querySelectorAll("dd")).toHaveLength(1);
  });

  it("hideUnchanged 隐藏未变更行;changed 显式覆盖", async () => {
    view = await mount(<DiffRows rows={ROWS} hideUnchanged testId="d" />);
    expect(view.host.querySelector('[data-test-id="d-row-region"]')).toBeNull();
    await view.rerender(<DiffRows rows={[{ key: "x", label: "金额", before: "1", after: "1", changed: true }]} hideUnchanged testId="d" />);
    expect(view.host.querySelector('[data-test-id="d-row-x"]')).not.toBeNull();
  });

  it("空值占位跟随 TableDefaultsProvider", async () => {
    view = await mount(
      <TableDefaultsProvider emptyPlaceholder="无">
        <DiffRows rows={ROWS} testId="d" />
      </TableDefaultsProvider>,
    );
    expect(byTestId(view.host, "d-row-note").querySelector("del")?.textContent).toBe("无");
  });

  it("英文目录", async () => {
    view = await mount(<DiffRows rows={ROWS} locale="en" testId="d" />);
    expect(byTestId(view.host, "d-row-owner").textContent).toContain("Before");
  });

  it("按工作区宽度(ws-sm)切三列,不看视口", async () => {
    view = await mount(<DiffRows rows={ROWS} testId="d" />);
    const owner = byTestId(view.host, "d-row-owner").className.split(/\s+/);
    expect(owner).toEqual(expect.arrayContaining(["grid-cols-1", "ws-sm:grid-cols-[minmax(6rem,1fr)_2fr_2fr]", "ws-sm:gap-4"]));
    expect(owner.some((c) => c.startsWith("sm:"))).toBe(false);
    expect(byTestId(view.host, "d-row-region").querySelector("dd")?.className).toContain("ws-sm:col-span-2");
  });

  it("hideUnchanged 且全未变更:一行「无变更」,不渲染空 dl", async () => {
    view = await mount(<DiffRows rows={[ROWS[1]]} hideUnchanged testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.tagName).toBe("P");
    expect(root.getAttribute("data-part")).toBe("empty");
    expect(root.textContent).toBe("无变更");
    expect(view.host.querySelector("dl")).toBeNull();
    await view.rerender(<DiffRows rows={[ROWS[1]]} hideUnchanged locale="en" testId="d" />);
    expect(byTestId(view.host, "d").textContent).toBe("No changes");
  });

  it("labels 逐键覆盖(Partial)", async () => {
    view = await mount(<DiffRows rows={ROWS} labels={{ before: "改前" }} testId="d" />);
    const owner = byTestId(view.host, "d-row-owner").textContent ?? "";
    expect(owner).toContain("改前");
    expect(owner).toContain("新值");
    await view.rerender(<DiffRows rows={[]} labels={{ noChanges: "未改动" }} testId="d" />);
    expect(byTestId(view.host, "d").textContent).toBe("未改动");
  });
});
