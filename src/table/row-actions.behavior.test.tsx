// @vitest-environment happy-dom
/**
 * 用户风险:同一类行动作在列表里是蓝字链接、在表格里却是海军蓝填充按钮(宿主各自手画 `<Button variant="primary">`),
 * 短动作贴列右缘、看起来不居中。
 * 钉住:表格的结构化行动作(`actions.items` / `actionsColumn(col, { items })`,宿主没有自画格子的 render)与 `ListRow actions` 同一外观 ——
 * xs 文字链接(`danger` → ghost-danger),最多露出 2 个(`maxInline` 可到 3)、其余进「⋯」;操作列表头与单元格居中;
 * 空数组不出容器;`onSelect` / `href` / 禁用 / 进行中照常。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { BUTTON_LABEL_CAP_CLASS, ROW_ACTIONS_SPACING_CLASS, buttonClasses } from "../primitives/button-classes";
import { ClientTable } from "./client-table";
import { actionsColumn } from "./column-preset-actions";
import type { RowAction } from "./row-actions";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  kind: "one" | "many" | "none";
}

const ROWS: Row[] = [
  { id: "a", name: "发货单 A", kind: "one" },
  { id: "b", name: "发货单 B", kind: "many" },
  { id: "c", name: "发货单 C", kind: "none" },
];

const COLUMNS: MobileColumn<Row>[] = [{ title: "单号", dataIndex: "name", key: "name" }];
const LABELS = { search: "搜索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const classes = (element: Element) => element.className.split(/\s+/);

function actionsFor(onSelect: (key: string, row: Row) => void) {
  return (row: Row): readonly RowAction[] => {
    if (row.kind === "none") return [];
    if (row.kind === "one") return [{ key: "audit", label: "审核", onSelect: () => onSelect("audit", row), testId: `audit-${row.id}` }];
    return [
      { key: "audit", label: "审核", onSelect: () => onSelect("audit", row), testId: `audit-${row.id}` },
      { key: "pool", label: "调整拼车", href: "/pool", testId: `pool-${row.id}` },
      { key: "void", label: "作废", danger: true, onSelect: () => onSelect("void", row), testId: `void-${row.id}` },
    ];
  };
}

/** xs 文字链接的完整类名(按钮与链接模式同一份;受阻 / 进行中只追加类)。 */
const LINK_XS_TOKENS = buttonClasses({ variant: "link", size: "xs" }).split(/\s+/).filter(Boolean);

function expectLink(element: HTMLElement) {
  expect(element.className.split(/\s+/)).toEqual(expect.arrayContaining(LINK_XS_TOKENS));
  expect(element.className).toContain("text-amber");
  expect(element.className).not.toContain("bg-action");
  expect(element.className).not.toContain("border-hairline-strong");
}

describe("表格结构化行动作 — actions.items", () => {
  it("画成 xs 文字链接,超过 2 个进「⋯」,点击带上本行", async () => {
    const onSelect = vi.fn();
    view = await mount(
      <ClientTable<Row> testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} pagination={false} mobile="table" actions={{ title: "操作", testId: "ops", items: actionsFor(onSelect) }} />,
    );
    expectLink(byTestId(view.host, "audit-a"));
    expectLink(byTestId(view.host, "audit-b"));
    expectLink(byTestId(view.host, "pool-b"));
    // 第 3 个动作收进「⋯」,不直接露出
    expect(view.host.querySelector("[data-test-id='void-b']")).toBeNull();
    expect(view.host.querySelectorAll("[data-test-id='ops-more']")).toHaveLength(1);

    await click(byTestId(view.host, "audit-b"));
    expect(onSelect).toHaveBeenCalledWith("audit", ROWS[1]);
    expect(byTestId(view.host, "pool-b").getAttribute("href")).toBe("/pool");
  });

  it("空数组 = 本行无操作:不出 row-actions 容器", async () => {
    view = await mount(
      <ClientTable<Row> testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} pagination={false} mobile="table" actions={{ title: "操作", testId: "ops", items: actionsFor(() => undefined) }} />,
    );
    expect(view.host.querySelectorAll("[data-part='row-actions']")).toHaveLength(2);
  });

  it("操作列居中:列 align center,动作条间距与 ListRow 同一套,表头与单元格 text-align center", async () => {
    view = await mount(
      <ClientTable<Row> testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} pagination={false} mobile="table" actions={{ title: "操作", testId: "ops", items: actionsFor(() => undefined) }} />,
    );
    const bar = view.host.querySelector<HTMLElement>("[data-part='row-actions']")!;
    // 按钮盒相邻、文字按钮内边距 6px(文字间距 14px)、标签 12em 封顶;表格格子里的按列对齐在 table.css
    expect(classes(bar)).toEqual(expect.arrayContaining(["inline-flex", "flex-nowrap", "items-center", ...ROW_ACTIONS_SPACING_CLASS.split(" "), "whitespace-nowrap", BUTTON_LABEL_CAP_CLASS]));
    expect(bar.hasAttribute("data-actions-grid")).toBe(true);
    expect(bar.closest("td")?.style.textAlign).toBe("center");
    const header = Array.from(view.host.querySelectorAll<HTMLElement>("th")).find((th) => th.textContent === "操作");
    expect(header?.style.textAlign).toBe("center");
  });
});

describe("maxInline", () => {
  it("写 3 时三个动作都露出、没有「⋯」;第 4 个起进「⋯」", async () => {
    const all: RowAction[] = ["上传", "生成", "豁免", "查看"].map((label, index) => ({ key: label, label, testId: `act-${index}` }));
    const table = (count: number) => (
      <ClientTable<Row> testId="t" rowKey="id" columns={COLUMNS} rows={ROWS.slice(0, 1)} labels={LABELS} pagination={false} mobile="table" actions={{ title: "操作", testId: "ops", maxInline: 3, items: () => all.slice(0, count) }} />
    );
    view = await mount(table(3));
    for (const id of ["act-0", "act-1", "act-2"]) expectLink(byTestId(view.host, id));
    expect(view.host.querySelector("[data-test-id='ops-more']")).toBeNull();
    await view.rerender(table(4));
    expectLink(byTestId(view.host, "act-2"));
    expect(view.host.querySelector("[data-test-id='act-3']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='ops-more']")).not.toBeNull();
  });
});

describe("actionsColumn(col, { items })", () => {
  it("items 生成同一套链接;无动作的行显示 note 弱化说明", async () => {
    const column = actionsColumn<Row>({ title: "操作" }, { items: actionsFor(() => undefined), note: (row) => (row.kind === "none" ? "已锁定" : null), testId: "ops" });
    expect(column).toMatchObject({ key: "actions", fixed: "right", align: "center", kind: "actions" });
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" columns={[...COLUMNS, column]} rows={ROWS} labels={LABELS} pagination={false} mobile="table" />);
    expectLink(byTestId(view.host, "audit-a"));
    const note = byTestId(view.host, "ops-note");
    expect(note.textContent).toBe("已锁定");
    expect(note.tagName).toBe("SPAN");
    expect(note.querySelector("button, a")).toBeNull();
    expect(note.firstElementChild?.className).not.toContain("truncate"); // 列宽封顶时换行,不截断
  });

  it("ghost-danger、进行中与禁用照常", async () => {
    const onSelect = vi.fn();
    const items: RowAction[] = [
      { key: "busy", label: "提交中", loading: true, onSelect, testId: "act-busy" },
      { key: "void", label: "作废", danger: true, disabled: true, onSelect, testId: "act-void" },
    ];
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        columns={[...COLUMNS, actionsColumn<Row>({ title: "操作" }, { items: () => items })]}
        rows={ROWS.slice(0, 1)}
        labels={LABELS}
        pagination={false}
        mobile="table"
      />,
    );
    const busy = byTestId(view.host, "act-busy");
    expectLink(busy);
    expect(busy.getAttribute("aria-busy")).toBe("true");
    const danger = byTestId(view.host, "act-void") as HTMLButtonElement;
    expect(danger.className).toContain("text-[rgb(var(--signal-ink))]");
    expect(danger.className).not.toContain("bg-[rgb(var(--signal-ink))]");
    expect(danger.disabled).toBe(true);
    await click(busy);
    await click(danger);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("blockedReason:置灰仍可聚焦,点了不触发 onSelect", async () => {
    const onSelect = vi.fn();
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        columns={[...COLUMNS, actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "invoice", label: "开票", blockedReason: "本月已结账", onSelect, testId: "act-lock" }] })]}
        rows={ROWS.slice(0, 1)}
        labels={LABELS}
        pagination={false}
        mobile="table"
      />,
    );
    const locked = byTestId(view.host, "act-lock") as HTMLButtonElement;
    expectLink(locked);
    expect(locked.disabled).toBe(false);
    expect(locked.getAttribute("aria-disabled")).toBe("true");
    await click(locked);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
