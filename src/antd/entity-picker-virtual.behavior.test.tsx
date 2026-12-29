// @vitest-environment happy-dom
/**
 * 用户风险:整库一次拉回的大目录(几百上千条)全部渲染进下拉,打开与滚动卡顿;
 * 又不能为此牺牲分组标题、也不能让只有几十条的常见场景换成虚拟列表(粗指针下选项高度由样式撑高)。
 * 选项超过阈值才自动虚拟滚动,分组标题照常显示。渲染真实 antd Select(不 mock)。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker, type EntityPickerLabels } from "./entity-picker";
import { ENTITY_VIRTUAL_THRESHOLD, optionCountOf } from "./entity-picker-options";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const LABELS: EntityPickerLabels = { placeholder: "选择", loading: "搜索中", empty: "无匹配", failed: "加载失败", unknown: "已删除或无权限", recent: "最近使用" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const rows = (count: number): Row[] => Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `客户${index}` }));

async function mountPicker(count: number, groupOf?: (row: Row) => string | null, onChange: (value: string | null) => void = () => undefined): Promise<void> {
  const items = rows(count);
  view = await mount(<EntityPicker<Row> testId="ep" load={vi.fn(async () => items)} getLabel={(row) => row.name} groupOf={groupOf} labels={LABELS} onChange={onChange} />);
  const root = view.host.querySelector<HTMLElement>(".ant-select");
  await act(async () => {
    root?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

const optionCount = () => document.body.querySelectorAll(".ant-select-item-option").length;

describe("EntityPicker — 大目录虚拟滚动", () => {
  it("阈值以内整表渲染(不虚拟)", async () => {
    await mountPicker(ENTITY_VIRTUAL_THRESHOLD);
    expect(optionCount()).toBe(ENTITY_VIRTUAL_THRESHOLD);
  });

  it("超过阈值自动虚拟:只渲染可视窗口内的选项", async () => {
    await mountPicker(ENTITY_VIRTUAL_THRESHOLD * 3);
    expect(optionCount()).toBeGreaterThan(0);
    expect(optionCount()).toBeLessThan(ENTITY_VIRTUAL_THRESHOLD * 3);
  });

  it("虚拟状态下分组标题照常显示", async () => {
    await mountPicker(ENTITY_VIRTUAL_THRESHOLD * 3, (row) => (Number(row.id.slice(1)) % 2 === 0 ? "甲组" : "乙组"));
    expect(document.body.querySelector(".ant-select-item-group")?.textContent).toBeTruthy();
  });

  it("虚拟状态下滚到后面的分组:窗口换到该组,并能选中其中的选项", async () => {
    const onChange = vi.fn();
    const total = ENTITY_VIRTUAL_THRESHOLD * 3;
    await mountPicker(total, (row) => `第${Math.floor(Number(row.id.slice(1)) / ENTITY_VIRTUAL_THRESHOLD) + 1}组`, onChange);
    const titles = () => Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).map((node) => node.getAttribute("title"));
    expect(titles()).toContain("客户0");
    expect(titles()).not.toContain(`客户${total - 1}`);
    const holder = document.body.querySelector<HTMLElement>(".rc-virtual-list-holder");
    if (!holder) throw new Error("no virtual list");
    await act(async () => {
      holder.scrollTop = 1_000_000;
      holder.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    await settle();
    // 窗口已移到末尾(第 3 组内):开头的选项不再渲染,末尾的才渲染。
    expect(titles()).not.toContain("客户0");
    expect(titles()).toContain(`客户${total - 1}`);
    const last = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((node) => node.getAttribute("title") === `客户${total - 1}`);
    if (!last) throw new Error("last option not rendered");
    await act(async () => {
      last.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onChange.mock.calls[0]?.[0]).toBe(`r${total - 1}`);
  });
});

describe("optionCountOf", () => {
  it("分组只数组内选项,标题不计", () => {
    expect(optionCountOf([{ value: "a", label: "a" }, { label: "组", options: [{ value: "b", label: "b" }, { value: "c", label: "c" }] }])).toBe(3);
  });
});
