// @vitest-environment happy-dom
/**
 * 用户风险：ListRow 的行操作按钮以前被迫塞进 `below` 另起一行，或放进整行链接里造成非法嵌套；
 * 多按钮 / 长标签在窄容器里折行错位，同一列表各行操作列分隔线对不齐。
 * 钉住 `ListRow actions`：动作格位于行链接 / 按钮之外、xs 单行 + 12em 截断、超过 2 个或窄宽收进「⋯」、
 * 禁用与加载态拦截、同一 `List` 经 `--easy-list-actions` 对齐且无操作行留空占位、`below` 保持在主栏下。
 */
import { act, useMemo, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { BUTTON_LABEL_CAP_CLASS, buttonClasses } from "./button-classes";
import { List, ListRow, type ListRowAction } from "./list-row";
import { LIST_ROW_ACTIONS_BAR_CLASS, LIST_ROW_ACTIONS_CELL_CLASS } from "./list-row-actions";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const REAL_RESIZE_OBSERVER = globalThis.ResizeObserver;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  globalThis.ResizeObserver = REAL_RESIZE_OBSERVER;
  resizeObservers.length = 0;
  document.body.querySelectorAll("[role='menu']").forEach((node) => node.remove());
});

/** 操作格按需分包:等所有占位格换成成品。 */
async function untilCells(host: HTMLElement): Promise<void> {
  for (let attempt = 0; attempt < 150 && host.querySelector("[data-part='list-row-actions'][data-pending]"); attempt++) await settle(15);
}

/** 挂载并等操作格分包到达。 */
async function mountList(node: ReactNode): Promise<MountedView> {
  const mounted = await mount(node);
  await untilCells(mounted.host);
  return mounted;
}

type ResizeCallback = (entries: ResizeObserverEntry[], observer: ResizeObserver) => void;
const resizeObservers: Array<{ callback: ResizeCallback; targets: Element[] }> = [];

class FakeResizeObserver {
  private readonly record: (typeof resizeObservers)[number];
  constructor(callback: ResizeCallback) {
    this.record = { callback, targets: [] };
    resizeObservers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.push(target);
  }
  unobserve(target: Element) {
    this.record.targets = this.record.targets.filter((item) => item !== target);
  }
  disconnect() {
    this.record.targets = [];
  }
}

function makeRect(width: number): DOMRect {
  return { left: 0, top: 0, right: width, bottom: 24, width, height: 24, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

describe("ListRow actions — 结构、隔离与状态", () => {
  it("操作格在行链接 <a> 与行按钮 <button> 之外，点击操作不触发行点击", async () => {
    const rowClicked = vi.fn();
    const actionClicked = vi.fn();
    view = await mountList(
      <List divided>
        <ListRow
          testId="link-row"
          title="销售出库单 SO-2026-001"
          trailing="12.5 吨"
          href="/orders/1"
          actions={[{ key: "confirm", label: "确认出库", onSelect: actionClicked, testId: "btn-confirm" }]}
        />
        <ListRow
          testId="btn-row"
          title="待补批号 DN-2026-002"
          trailing="8.0 吨"
          onClick={rowClicked}
          actions={[{ key: "lot", label: "补选批号", onSelect: actionClicked, testId: "btn-lot" }]}
        />
      </List>,
    );

    const link = view.host.querySelector<HTMLAnchorElement>("[data-test-id='link-row'] a[href='/orders/1']");
    const confirmBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='btn-confirm']");
    expect(link).not.toBeNull();
    expect(confirmBtn).not.toBeNull();
    expect(link!.contains(confirmBtn!)).toBe(false);
    expect(confirmBtn!.getAttribute("data-size")).toBe("xs");

    const rowBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='btn-row'] [data-part='list-row-button']");
    const lotBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='btn-lot']");
    expect(rowBtn).not.toBeNull();
    expect(lotBtn).not.toBeNull();
    expect(rowBtn!.contains(lotBtn!)).toBe(false);

    await click(lotBtn!);
    expect(actionClicked).toHaveBeenCalledTimes(1);
    expect(rowClicked).not.toHaveBeenCalled();

    const bar = view.host.querySelector<HTMLElement>("[data-test-id='link-row-actions']");
    expect(bar?.className).toContain("whitespace-nowrap");
    expect(bar?.className).toContain("border-l");
    expect(bar?.className).toContain("border-hairline");
    expect(bar?.className).toContain(BUTTON_LABEL_CAP_CLASS);
  });

  it("支持 disabled、loading（busy 态保留焦点且拦点击）与 danger 变体", async () => {
    const onSelect = vi.fn();
    view = await mountList(
      <List>
        <ListRow
          testId="state-row"
          title="领用申请"
          actions={[
            { key: "disabled", label: "已出库", disabled: true, onSelect, testId: "act-disabled" },
            { key: "loading", label: "提交中", loading: true, onSelect, testId: "act-loading" },
          ]}
        />
        <ListRow
          testId="danger-row"
          title="草稿单据"
          actions={[{ key: "delete", label: "作废", danger: true, onSelect, testId: "act-danger" }]}
        />
      </List>,
    );

    const disabledBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='act-disabled']")!;
    const loadingBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='act-loading']")!;
    expect(disabledBtn.disabled).toBe(true);
    expect(loadingBtn.disabled).toBe(false);
    expect(loadingBtn.getAttribute("aria-busy")).toBe("true");
    expect(loadingBtn.getAttribute("aria-disabled")).toBe("true");
    expect(loadingBtn.querySelector("[data-part='spinner']")).not.toBeNull();

    await click(disabledBtn);
    await click(loadingBtn);
    expect(onSelect).not.toHaveBeenCalled();

    const dangerBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='act-danger']")!;
    // 强调由位置决定:行动作一律文字链接,`danger` 是同档的 ghost-danger
    expect(dangerBtn.className).toContain("text-[rgb(var(--signal-ink))]");
    expect(dangerBtn.className).not.toContain("bg-[rgb(var(--signal-ink))]");
    await click(dangerBtn);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("行动作一律 xs 文字链接,在共享列宽里水平居中(垂直居中不变)", async () => {
    view = await mountList(
      <List>
        <ListRow testId="todo-a" title="审批 A" actions={[{ key: "handle", label: "办理", testId: "act-handle" }]} />
        <ListRow testId="todo-b" title="审批 B" actions={[{ key: "out", label: "确认出库", testId: "act-out" }, { key: "view", label: "查看", href: "/x", testId: "act-view" }]} />
      </List>,
    );
    for (const id of ["act-handle", "act-out", "act-view"]) {
      const button = view.host.querySelector<HTMLElement>(`[data-test-id='${id}']`)!;
      // 按渲染出的类名认 xs 文字链接(链接模式 `<a>` 不写 data-size)
      expect(button.className.split(/\s+/)).toEqual(expect.arrayContaining(buttonClasses({ variant: "link", size: "xs" }).split(/\s+/).filter(Boolean)));
      expect(button.className).toContain("text-amber");
      expect(button.className).not.toContain("bg-action");
      expect(button.className).not.toContain("border-hairline-strong");
    }
    for (const id of ["todo-a-actions", "todo-b-actions"]) {
      const classes = view.host.querySelector<HTMLElement>(`[data-test-id='${id}']`)!.className.split(/\s+/);
      expect(classes).toEqual(expect.arrayContaining(["justify-center-safe", "items-center"]));
      expect(classes).not.toContain("justify-end");
    }
    expect(LIST_ROW_ACTIONS_BAR_CLASS.split(" ")).toContain("justify-center-safe");
  });

  it("below 与 actions 共存时，below 留在主列（col-start-1），操作格仅占内容行", async () => {
    view = await mountList(
      <List>
        <ListRow
          testId="below-row"
          title="过磅审核"
          below={<div data-test-id="below-form">装车明细表单</div>}
          actions={[{ key: "audit", label: "审核", testId: "act-audit" }]}
        />
      </List>,
    );

    const layout = view.host.querySelector("[data-test-id='below-row'] [data-part='list-row-layout']");
    const belowEl = view.host.querySelector("[data-test-id='below-row'] [data-part='list-row-below']");
    const cell = view.host.querySelector("[data-test-id='below-row'] [data-part='list-row-actions-cell']");
    expect(layout).not.toBeNull();
    expect(belowEl?.className).toContain("col-start-1");
    expect(cell?.contains(belowEl!)).toBe(false);
  });
});

describe("ListRow actions — 列宽对齐与窄宽折叠", () => {
  it("同一 List 共享最宽动作列 --easy-list-actions，无操作行保留等宽空操作格，移除动作后清空变量", async () => {
    const widthsByLabel: Record<string, number> = {
      确认出库: 64,
      生成红字出库单: 112,
      关联出库单: 84,
    };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const part = this.getAttribute("data-part");
      if (part === "list-row") return makeRect(640);
      if (part === "list-row-actions-measure-item") return makeRect(widthsByLabel[this.textContent?.trim() ?? ""] ?? 60);
      if (part === "list-row-actions-measure-menu") return makeRect(24);
      return makeRect(0);
    });

    function Demo() {
      const [withActions, setWithActions] = useState(true);
      return (
        <>
          <button type="button" data-test-id="toggle-actions" onClick={() => setWithActions((v) => !v)}>
            切换
          </button>
          <List testId="aligned-list" divided>
            <ListRow
              testId="r1"
              title="发货审批"
              trailing="5 吨"
              actions={withActions ? [{ key: "a", label: "确认出库" }] : undefined}
            />
            <ListRow
              testId="r2"
              title="红字出库"
              trailing="12 吨"
              actions={
                withActions
                  ? [
                      { key: "b1", label: "生成红字出库单" },
                      { key: "b2", label: "关联出库单" },
                    ]
                  : undefined
              }
            />
            <ListRow testId="r3" title="无操作行" trailing="3 吨" />
          </List>
        </>
      );
    }

    view = await mountList(<Demo />);
    const list = view.host.querySelector<HTMLUListElement>("[data-test-id='aligned-list']")!;
    expect(list.getAttribute("data-has-actions")).toBe("true");
    // r2 两个按钮相邻：112 + 84 = 196 + 13(1px border + 12px pl-3) = 209px
    expect(list.style.getPropertyValue("--easy-list-actions")).toBe("209px");
    // r3 无操作但保留等宽空操作格，保证 trailing 对齐
    expect(view.host.querySelector("[data-test-id='r3'] [data-part='list-row-actions-empty']")).not.toBeNull();

    await click(view.host.querySelector("[data-test-id='toggle-actions']")!);
    expect(list.getAttribute("data-has-actions")).toBeNull();
    expect(list.style.getPropertyValue("--easy-list-actions")).toBe("");
    expect(view.host.querySelector("[data-test-id='r3'] [data-part='list-row-actions-empty']")).toBeNull();
  });

  it("容器宽度变化经 ResizeObserver（同一组操作、只改行宽）重算可见按钮数，窄到全部收进「⋯」，永不换行", async () => {
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    let rowWidth = 260;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const part = this.getAttribute("data-part");
      if (part === "list-row") return makeRect(rowWidth);
      if (part === "list-row-actions-measure-item") return makeRect(96);
      if (part === "list-row-actions-measure-menu") return makeRect(24);
      return makeRect(0);
    });

    function Narrow() {
      const actions = useMemo<ListRowAction[]>(
        () => [
          { key: "a", label: "生成红字出库单", testId: "n-a" },
          { key: "b", label: "关联出库单", testId: "n-b" },
        ],
        [],
      );
      return (
        <List testId="narrow-list">
          <ListRow testId="narrow-row" title="窄容器测试行" actions={actions} />
        </List>
      );
    }
    view = await mountList(<Narrow />);

    // rowWidth=260, bodyReserve=min(192, 130)=130, budget=260-130-25=105 → 1个(96)+menu(24)=120 > 105 → 全部收进「⋯」(0 visible)
    const bar = view.host.querySelector<HTMLElement>("[data-test-id='narrow-row-actions']")!;
    expect(bar.getAttribute("data-visible")).toBe("0");
    expect(bar.className).toContain("flex-nowrap");
    expect(view.host.querySelector("[data-test-id='n-a']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='narrow-row-actions-more']")).not.toBeNull();

    // 行宽走共用观察器：长列表不为每行单独 new 观察器
    const row = view.host.querySelector<HTMLElement>("[data-test-id='narrow-row']")!;
    const observers = resizeObservers.filter((record) => record.targets.includes(row));
    expect(observers).toHaveLength(1);

    // 只改行宽（操作不变、不重渲染宿主）→ 360: bodyReserve=180, budget=155 → 1个 + 「⋯」= 120 ≤ 155，2个 = 192 > 155
    rowWidth = 360;
    const entry = { target: row, contentRect: { width: 360, height: 40 }, borderBoxSize: [{ inlineSize: 360, blockSize: 40 }] } as unknown as ResizeObserverEntry;
    await act(async () => observers[0]!.callback([entry], observers[0] as unknown as ResizeObserver));
    expect(bar.getAttribute("data-visible")).toBe("1");
    expect(view.host.querySelector("[data-test-id='n-a']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='n-b']")).toBeNull();

    // 再变宽到 640：两个都露出，「⋯」消失
    rowWidth = 640;
    const wide = { target: row, contentRect: { width: 640, height: 40 }, borderBoxSize: [{ inlineSize: 640, blockSize: 40 }] } as unknown as ResizeObserverEntry;
    await act(async () => observers[0]!.callback([wide], observers[0] as unknown as ResizeObserver));
    expect(bar.getAttribute("data-visible")).toBe("2");
    expect(view.host.querySelector("[data-test-id='narrow-row-actions-more']")).toBeNull();
  });
});

describe("ListRow actions — 无操作列表、测宽副本与分包占位", () => {
  it("整列表没有操作时 DOM 与以前一致：无 list-row-layout 容器、无 data-has-actions、无 --easy-list-actions", async () => {
    view = await mountList(
      <List testId="plain-list" divided>
        <ListRow testId="p1" title="普通行" trailing="1 吨" href="/a" />
        <ListRow testId="p2" title="普通行二" below={<span>备注</span>} />
      </List>,
    );
    const list = view.host.querySelector<HTMLUListElement>("[data-test-id='plain-list']")!;
    expect(list.getAttribute("data-has-actions")).toBeNull();
    expect(list.style.getPropertyValue("--easy-list-actions")).toBe("");
    expect(view.host.querySelector("[data-part='list-row-layout']")).toBeNull();
    expect(view.host.querySelector("[data-part='list-row-actions-empty']")).toBeNull();
    // 行正文仍是 li 的直接子节点
    const p1 = view.host.querySelector("[data-test-id='p1']")!;
    expect(p1.firstElementChild?.tagName).toBe("A");
  });

  it("无操作行的空操作格与有操作行共用同一外壳与分隔线(内容与操作列之间的竖线每行连续)", async () => {
    view = await mountList(
      <List testId="divider-list">
        <ListRow testId="d1" title="有操作行" actions={[{ key: "a", label: "确认出库" }]} />
        <ListRow testId="d2" title="无操作行" />
      </List>,
    );
    const withActions = view.host.querySelector<HTMLElement>("[data-test-id='d1'] [data-part='list-row-actions']")!;
    const empty = view.host.querySelector<HTMLElement>("[data-test-id='d2'] [data-part='list-row-actions-empty']")!;
    const emptyBar = empty.firstElementChild as HTMLElement;
    // 分隔线类名取自同一份常量,不是各写一份
    expect(emptyBar.className).toBe(LIST_ROW_ACTIONS_BAR_CLASS);
    expect(emptyBar.className).toContain("border-l");
    expect(emptyBar.className).toContain("border-hairline");
    expect(withActions.className).toContain(LIST_ROW_ACTIONS_BAR_CLASS);
    // 外壳同为 self-stretch 的操作格,与有操作行同高
    expect(empty.className).toContain(LIST_ROW_ACTIONS_CELL_CLASS);
    expect(withActions.closest("[data-part='list-row-actions-cell']")!.className).toBe(empty.className);
    expect(empty.getAttribute("aria-hidden")).toBe("true");
    expect(empty.textContent).toBe("");
  });

  it("列表的「有操作」翻转时无操作行不重挂载（行正文是同一个节点）", async () => {
    function Flip() {
      const [on, setOn] = useState(true);
      const actions = useMemo<ListRowAction[] | undefined>(() => (on ? [{ key: "a", label: "确认出库" }] : undefined), [on]);
      return (
        <>
          <button type="button" data-test-id="flip" onClick={() => setOn((value) => !value)}>
            切换
          </button>
          <List testId="flip-list">
            <ListRow testId="f1" title="有操作行" actions={actions} />
            <ListRow testId="f2" title="无操作行" href="/f2" />
          </List>
        </>
      );
    }
    view = await mountList(<Flip />);
    const before = view.host.querySelector("[data-test-id='f2'] a");
    expect(before).not.toBeNull();
    await click(view.host.querySelector("[data-test-id='flip']")!);
    expect(view.host.querySelector("[data-test-id='flip-list']")!.getAttribute("data-has-actions")).toBeNull();
    // 退成单列，不留空操作格
    expect(view.host.querySelector("[data-test-id='f2'] [data-part='list-row-actions-empty']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='f2'] a")).toBe(before);
    await click(view.host.querySelector("[data-test-id='flip']")!);
    await untilCells(view.host);
    expect(view.host.querySelector("[data-test-id='f2'] a")).toBe(before);
    expect(view.host.querySelector("[data-test-id='f2'] [data-part='list-row-actions-empty']")).not.toBeNull();
  });

  it("测宽副本与可见按钮同一套标签结构（button-label + 12em 封顶），进行中带同尺寸转圈占位", async () => {
    const long = "生成红字出库单并同步到总账系统";
    view = await mountList(
      <List>
        <ListRow
          testId="m"
          title="测宽"
          actions={[
            { key: "long", label: long, testId: "m-long" },
            { key: "busy", label: "提交中", loading: true, testId: "m-busy" },
          ]}
        />
      </List>,
    );
    const measure = view.host.querySelector<HTMLElement>("[data-test-id='m'] [data-part='list-row-actions-measure']")!;
    const capped = measure.firstElementChild as HTMLElement;
    expect(capped.className).toContain(BUTTON_LABEL_CAP_CLASS);
    const items = measure.querySelectorAll<HTMLElement>("[data-part='list-row-actions-measure-item']");
    const measuredLabel = items[0]!.querySelector<HTMLElement>("[data-part='button-label']")!;
    const visibleLabel = view.host.querySelector<HTMLElement>("[data-test-id='m-long'] [data-part='button-label']")!;
    expect(measuredLabel.textContent).toBe(long);
    expect(measuredLabel.className).toBe(visibleLabel.className);
    // 进行中：可见按钮有转圈，测宽副本有同一盒子的占位
    expect(view.host.querySelector("[data-test-id='m-busy'] [data-part='spinner']")).not.toBeNull();
    expect(items[1]!.querySelector("[data-part='spinner-box']")).not.toBeNull();
    expect(items[0]!.querySelector("[data-part='spinner-box']")).toBeNull();
  });
});
