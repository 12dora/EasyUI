// @vitest-environment happy-dom
/**
 * 用户风险:按内容定宽的表格藏在未激活的页签 / 折叠里挂载(量不到),显示出来后列宽不跟上;卡片被拖窄 / 窗口缩小后
 * 名称列不收窄、直接横向滚动。钉住:从隐藏变为显示时重量,容器宽变化(ResizeObserver)时重算分配。
 * happy-dom 不排版:文字宽按估算字宽模拟 Range,容器宽经假的 ResizeObserver 回报。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { textWidthUnits } from "../primitives/content-width";
import { ClientTable } from "./client-table";
import { actionsColumn } from "./column-preset-actions";
import type { DataTableLabels } from "./data-table";
import { headerMinWidthOf } from "./node-text";
import { withEllipsis, type MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = { search: "Search", reset: "Reset", filter: "Filter", sortAsc: "Asc", sortDesc: "Desc", empty: "Empty", pageSize: "/ page" };
const textPx = (text: string) => textWidthUnits(text) * 7;

interface Row {
  id: string;
  name: string;
}

const COLUMNS: MobileColumn<Row>[] = [
  withEllipsis<Row>({ title: "客户", dataIndex: "name", key: "name" }, { fit: { max: 220 } }),
  { title: "金额", dataIndex: "amount", key: "amount", width: 128 },
  actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "audit", label: "审核" }], width: "one", grow: 1 }),
];
const ROWS: Row[] = [{ id: "a", name: "张三建材有限公司" }];
const NAME_MIN = Math.max(64, headerMinWidthOf({ title: "客户" }, true));

type Listener = (entries: { target: Element; contentRect: { width: number; height: number } }[]) => void;
const observers: { callback: Listener; targets: Element[] }[] = [];
const REAL_RO = globalThis.ResizeObserver;
const originalCreateRange = document.createRange.bind(document);
let container = 0;
let visible = false;
let view: MountedView | null = null;

class FakeResizeObserver {
  private readonly record: (typeof observers)[number];
  constructor(callback: Listener) {
    this.record = { callback, targets: [] };
    observers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.push(target);
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  observers.length = 0;
  container = 0;
  visible = false;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
  document.createRange = () => {
    const range = originalCreateRange();
    range.getBoundingClientRect = () => {
      const width = textPx(range.startContainer.textContent ?? "");
      return { left: 0, top: 0, right: width, bottom: 20, width, height: 20, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
    return range;
  };
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "table-root" ? container : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "checkVisibility", {
    configurable: true,
    value(this: HTMLElement) {
      return this.getAttribute("data-part") === "table-root" ? visible : true;
    },
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL_RO;
  document.createRange = originalCreateRange;
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  delete (HTMLElement.prototype as { checkVisibility?: unknown }).checkVisibility;
});

function root(): HTMLElement {
  return view!.host.querySelector("[data-test-id='fit-resize']") as HTMLElement;
}

function nameWidth(): number {
  const col = root().querySelector("table colgroup col") as HTMLElement | null;
  return Number.parseFloat(col?.style.width ?? "0") || 0;
}

/** 表格根节点的宽经 ResizeObserver 回报。 */
function resizeRoot(width: number): void {
  container = width;
  act(() => {
    for (const observer of observers) {
      const target = observer.targets.find((element) => element === root());
      if (target) observer.callback([{ target, contentRect: { width, height: 200 } }]);
    }
  });
}

function padding(): number {
  const td = root().querySelector("tbody td[data-fit-col]") as HTMLElement;
  const style = getComputedStyle(td);
  return ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((sum, key) => sum + (Number.parseFloat(style[key as "paddingLeft"]) || 0), 0);
}

describe("ClientTable — fit:隐藏 → 显示、容器变宽变窄", () => {
  it("挂载时藏着(量不到):停在下限;显示出来后按内容定宽", async () => {
    view = await mount(<ClientTable<Row> testId="fit-resize" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} pagination={false} mobile="table" />);
    expect(nameWidth()).toBe(NAME_MIN);
    visible = true;
    resizeRoot(1000);
    expect(nameWidth()).toBe(Math.max(NAME_MIN, Math.ceil(textPx("张三建材有限公司") + padding())));
  });

  it("容器变窄到放不下:名称列收窄;再变宽:回到内容宽", async () => {
    visible = true;
    container = 1000;
    view = await mount(<ClientTable<Row> testId="fit-resize" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} pagination={false} mobile="table" />);
    const fitted = nameWidth();
    resizeRoot(fitted + 128 + 120 - 20);
    expect(nameWidth()).toBe(fitted - 20);
    resizeRoot(1000);
    expect(nameWidth()).toBe(fitted);
  });
});
