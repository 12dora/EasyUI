// @vitest-environment happy-dom
/**
 * 用户风险:列标签错位、读屏重复念列名;只读时还能增删、窄容器里永远叠成单列。这里钉住 RepeatableRows 的列标签与 disabled 契约。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ControlSizeProvider } from "../control-size";
import { type RepeatableRowsProps } from "./repeatable-rows";
import { Harness, rowKeys, type Clause } from "./repeatable-rows.test-harness";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const twoFields = (row: { testId?: string; columnLabelId?: (column: number) => string | undefined }) => (
  <>
    <input aria-labelledby={row.columnLabelId?.(0)} data-test-id={`${row.testId}-word`} />
    <input aria-labelledby={row.columnLabelId?.(1)} data-test-id={`${row.testId}-qty`} />
  </>
);
const labelsOf = (host: HTMLElement, key: string) =>
  Array.from(byTestId(host, `clauses-row-${key}`).querySelectorAll<HTMLElement>("[data-part='repeatable-rows-column-label']"));

describe("RepeatableRows 列标签", () => {

  it("Fragment 每个顶层节点是一列;columnLabelId 指向标签,接了它的列容器不再是 group(不重复念列名)", async () => {
    view = await mount(<Harness columnLabels={["关键词", "数量"]} renderRow={twoFields} />);
    const labels = labelsOf(view.host, "a");
    expect(labels.map((label) => label.textContent)).toEqual(["关键词", "数量"]);
    const cells = byTestId(view.host, "clauses-row-a").querySelectorAll<HTMLElement>("[data-part='repeatable-rows-cell']");
    expect(cells).toHaveLength(2);
    expect(cells[1].hasAttribute("role")).toBe(false);
    expect(cells[1].hasAttribute("aria-labelledby")).toBe(false);
    expect(byTestId(view.host, "clauses-row-a-qty").getAttribute("aria-labelledby")).toBe(labels[1].id);
    // always(缺省):每行都可见,删除钮垫同高占位。
    expect(labelsOf(view.host, "b").every((label) => !label.className.includes("sr-only"))).toBe(true);
    const spacer = byTestId(view.host, "clauses-row-a").querySelector("[data-part='repeatable-rows-remove-spacer']")!;
    expect(spacer.getAttribute("aria-hidden")).toBe("true");
    expect(spacer.className.split(" ")).toContain("invisible");
  });

  it("没接 columnLabelId 的列:列容器是以标签命名的 group", async () => {
    view = await mount(
      <Harness
        columnLabels={["关键词", "数量"]}
        renderRow={(row) => (
          <>
            <input data-test-id={`${row.testId}-word`} />
            <input data-test-id={`${row.testId}-qty`} />
          </>
        )}
      />,
    );
    const labels = labelsOf(view.host, "a");
    const cells = byTestId(view.host, "clauses-row-a").querySelectorAll<HTMLElement>("[data-part='repeatable-rows-cell']");
    expect(cells[0].getAttribute("role")).toBe("group");
    expect(cells[0].getAttribute("aria-labelledby")).toBe(labels[0].id);
  });

  it("条件列关掉时留空格子占住轨道(带本列标签):后面的列不前移、单元格不换 key;无标签列的 columnLabelId 为 undefined", async () => {
    const ids: Array<string | undefined> = [];
    const threeFields = (show: boolean) => (row: { testId?: string; columnLabelId?: (column: number) => string | undefined }) => {
      ids.push(row.columnLabelId?.(3));
      return (
        <>
          <input data-test-id={`${row.testId}-a`} />
          {show && <input data-test-id={`${row.testId}-b`} />}
          <input aria-labelledby={row.columnLabelId?.(2)} data-test-id={`${row.testId}-c`} />
        </>
      );
    };
    view = await mount(<Harness columnLabels={["甲", "乙", "丙"]} renderRow={threeFields(true)} />);
    const before = byTestId(view.host, "clauses-row-a-c");
    await view.rerender(<Harness columnLabels={["甲", "乙", "丙"]} renderRow={threeFields(false)} />);
    expect(labelsOf(view.host, "a").map((label) => label.textContent)).toEqual(["甲", "乙", "丙"]);
    const cells = Array.from(byTestId(view.host, "clauses-row-a").querySelectorAll<HTMLElement>("[data-part='repeatable-rows-cell']"));
    expect(cells.map((cell) => cell.dataset.empty ?? "")).toEqual(["", "true", ""]);
    expect(cells[1].hasAttribute("role")).toBe(false);
    const c = byTestId(view.host, "clauses-row-a-c");
    expect(c).toBe(before);
    expect(document.getElementById(c.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("丙");
    expect(ids.every((id) => id === undefined)).toBe(true);
  });

  it("labelMode=first:第一行始终可见;其余行叠成单列时可见,宽档(与 wrapAt 同一断点)只给读屏", async () => {
    view = await mount(<Harness columnLabels={["关键词", "数量"]} labelMode="first" wrapAt="md" renderRow={twoFields} />);
    for (const label of labelsOf(view.host, "a")) {
      expect(label.className.split(" ").some((name) => name.endsWith("sr-only"))).toBe(false);
    }
    for (const label of labelsOf(view.host, "b")) {
      const classes = label.className.split(" ");
      expect(classes).toContain("ws-md:sr-only");
      expect(classes).not.toContain("sr-only");
    }
    const spacer = byTestId(view.host, "clauses-row-b").querySelector("[data-part='repeatable-rows-remove-spacer']")!;
    expect(spacer.className.split(" ")).toContain("ws-md:sr-only");
  });

  it("labelMode=narrow:叠成单列时可见,宽档(与 wrapAt 同一断点)只给读屏", async () => {
    view = await mount(<Harness columnLabels={["关键词", "数量"]} labelMode="narrow" wrapAt="md" renderRow={twoFields} />);
    for (const label of [...labelsOf(view.host, "a"), ...labelsOf(view.host, "b")]) {
      const classes = label.className.split(" ");
      expect(classes).toContain("ws-md:sr-only");
      expect(classes).not.toContain("sr-only");
    }
  });

});

describe("RepeatableRows 列契约(空列、无标签列、必填列、开发期核对)", () => {
  it("不给 columnLabels:不包列容器,行内容原样放进字段区;空节点渲染空格子占住轨道", async () => {
    view = await mount(<Harness />);
    expect(view.host.querySelector("[data-part='repeatable-rows-cell']")).toBeNull();
    expect(view.host.querySelector("[data-part='repeatable-rows-remove-spacer']")).toBeNull();
    await view.rerender(<Harness columns="1fr 1fr" renderRow={(row) => <>{null}<input aria-label="数量" data-test-id={`${row.testId}-qty`} /></>} />);
    const fields = byTestId(view.host, "clauses-row-a").querySelector("[data-part='repeatable-rows-fields']")!;
    expect(fields.children).toHaveLength(2);
    expect((fields.children[0] as HTMLElement).dataset.empty).toBe("true");
    expect(fields.children[1]).toBe(byTestId(view.host, "clauses-row-a-qty"));
  });

  it("没有标签的列垫同高的不可见标签(控件与有标签的列同一条顶边);requiredColumns 的列标签星号在前", async () => {
    view = await mount(<Harness columnLabels={["关键词", null]} requiredColumns={[0]} renderRow={twoFields} />);
    const cells = byTestId(view.host, "clauses-row-a").querySelectorAll<HTMLElement>("[data-part='repeatable-rows-cell']");
    const spacer = cells[1].firstElementChild as HTMLElement;
    expect(spacer.dataset.part).toBe("repeatable-rows-label-spacer");
    expect(spacer.getAttribute("aria-hidden")).toBe("true");
    expect(spacer.className.split(" ")).toContain("invisible");
    // 占位与标签同一类(同字号行高)、内容是不换行空格(普通空格折叠后零高,控件会比有标签的列高一行)。
    expect(spacer.textContent).toBe("\u00a0");
    const label = labelsOf(view.host, "a")[0];
    expect(spacer.className.replace("invisible ", "")).toBe(label.className);
    expect(label.firstElementChild?.getAttribute("data-part")).toBe("required-mark");
    expect(label.textContent).toBe("*关键词");
    expect(byTestId(view.host, "clauses-row-a").querySelector("[data-part='repeatable-rows-fields']")!.className.split(" ")).toContain("items-start");
  });

  it("开发期:列数与 columns 轨道数 / columnLabels 项数对不上时报一次错", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(<Harness testId="mismatch" columns="minmax(0,2fr) 6rem repeat(2, 1fr)" columnLabels={["关键词", "数量", "单位"]} renderRow={twoFields} />);
    const calls = error.mock.calls.filter(([message]) => String(message).includes("RepeatableRows mismatch"));
    expect(calls).toHaveLength(1);
    expect(String(calls[0][0])).toContain("4 条轨道");
    expect(String(calls[0][0])).toContain("3 项");
    error.mockClear();
    await view.rerender(<Harness testId="mismatch" columns="minmax(0,2fr) 6rem" columnLabels={["关键词", "数量"]} renderRow={twoFields} />);
    expect(error.mock.calls.filter(([message]) => String(message).includes("RepeatableRows mismatch"))).toHaveLength(0);
    error.mockRestore();
  });
});

describe("RepeatableRows disabled(只读)", () => {
  const lockedRow: RepeatableRowsProps<Clause>["renderRow"] = (row) => (
    <input aria-label="关键词" disabled={row.disabled} defaultValue={row.item.word} data-test-id={`${row.testId}-word`} />
  );

  it("只读:不渲染添加控件与删除钮、不留空位,row.disabled 交给宿主控件;解除后恢复", async () => {
    view = await mount(<Harness disabled renderRow={lockedRow} motion="none" />);
    expect(byTestId(view.host, "clauses").getAttribute("data-disabled")).toBe("true");
    expect(view.host.querySelector("[data-part='repeatable-rows-add-slot']")).toBeNull();
    expect(view.host.querySelector("[data-part='repeatable-rows-remove']")).toBeNull();
    expect(view.host.querySelector("[data-part='repeatable-rows-remove-placeholder']")).toBeNull();
    expect((byTestId(view.host, "clauses-row-a-word") as HTMLInputElement).disabled).toBe(true);
    await view.rerender(<Harness renderRow={lockedRow} motion="none" />);
    expect(byTestId(view.host, "clauses").hasAttribute("data-disabled")).toBe(false);
    expect((byTestId(view.host, "clauses-row-a-word") as HTMLInputElement).disabled).toBe(false);
    expect(byTestId(view.host, "clauses-add")).toBeTruthy();
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toEqual(["b"]);
  });

  it("只读卡片:标题行只有「第 N 行」,没有删除钮、占位与列标签垫位;没有添加钮", async () => {
    view = await mount(<Harness disabled layout="cards" columnLabels={["关键词"]} min={1} max={5} renderRow={lockedRow} motion="none" />);
    const header = byTestId(view.host, "clauses-row-a").querySelector<HTMLElement>("[data-part='repeatable-rows-card-header']")!;
    expect(header.children).toHaveLength(1);
    expect(header.textContent).toBe("第 1 行");
    expect(view.host.querySelector("[data-part='repeatable-rows-remove-spacer']")).toBeNull();
    expect(view.host.querySelector("[data-part='repeatable-rows-add-slot']")).toBeNull();
  });

  it("只读时自定义添加控件也不渲染,row.remove 是空操作", async () => {
    let remove: (() => void) | undefined;
    view = await mount(
      <Harness
        disabled
        motion="none"
        renderRow={(row) => {
          remove = row.remove;
          return <input aria-label="关键词" />;
        }}
        add={() => <span data-test-id="custom-add">添加</span>}
      />,
    );
    expect(view.host.querySelector("[data-test-id='custom-add']")).toBeNull();
    remove?.();
    await settle(5);
    expect(rowKeys(view.host)).toEqual(["a", "b"]);
  });
});

describe("RepeatableRows wrapAt 窄容器档", () => {
  const fieldsOf = (host: HTMLElement) => byTestId(host, "clauses-row-a").querySelector<HTMLElement>("[data-part='repeatable-rows-fields']")!.className.split(/\s+/);
  const twoFields = (row: { testId?: string }) => (
    <>
      <input aria-label="值" data-test-id={`${row.testId}-value`} />
      <input aria-label="显示名" data-test-id={`${row.testId}-label`} />
    </>
  );

  it("xs:窄于 20rem 才叠成单列(同名 workspace 容器查询);narrow 标签按同一档只给读屏", async () => {
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" wrapAt="xs" columnLabels={["值", "显示名"]} labelMode="narrow" renderRow={twoFields} />);
    expect(fieldsOf(view.host)).toEqual(expect.arrayContaining(["grid-cols-1", "@min-[20rem]/workspace:grid-cols-[var(--easy-repeatable-cols)]"]));
    const label = byTestId(view.host, "clauses-row-a").querySelector<HTMLElement>("[data-part='repeatable-rows-column-label']")!;
    expect(label.className.split(" ")).toContain("@min-[20rem]/workspace:sr-only");
  });

  it("xs 不给 columns:字段等分同样按 20rem 档", async () => {
    view = await mount(<Harness wrapAt="xs" renderRow={twoFields} />);
    expect(fieldsOf(view.host)).toEqual(expect.arrayContaining(["@min-[20rem]/workspace:grid-flow-col", "@min-[20rem]/workspace:auto-cols-fr"]));
  });

  it("never:任何宽度都排一行(没有 grid-cols-1 与容器查询类),narrow 标签始终只给读屏", async () => {
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" wrapAt="never" columnLabels={["值", "显示名"]} labelMode="narrow" renderRow={twoFields} />);
    const classes = fieldsOf(view.host);
    expect(classes).toContain("grid-cols-[var(--easy-repeatable-cols)]");
    expect(classes).not.toContain("grid-cols-1");
    expect(classes.some((name) => name.includes(":"))).toBe(false);
    const label = byTestId(view.host, "clauses-row-a").querySelector<HTMLElement>("[data-part='repeatable-rows-column-label']")!;
    expect(label.className.split(" ")).toContain("sr-only");
  });

  it("never 不给 columns:字段等分排一行", async () => {
    view = await mount(<Harness wrapAt="never" renderRow={twoFields} />);
    expect(fieldsOf(view.host)).toEqual(expect.arrayContaining(["grid-flow-col", "auto-cols-fr"]));
  });
});

describe("RepeatableRows 默认添加钮尺寸", () => {
  it("不写死尺寸:跟随所在的控件尺寸(放进字段控件槽时与同行输入框同高)", async () => {
    view = await mount(<Harness motion="none" />);
    const mdClass = byTestId(view.host, "clauses-add").className;
    await view.rerender(
      <ControlSizeProvider size="sm">
        <Harness motion="none" />
      </ControlSizeProvider>,
    );
    const smClass = byTestId(view.host, "clauses-add").className;
    expect(smClass).not.toBe(mdClass);
    expect(mdClass).toContain("h-8");
    expect(smClass).toContain("h-6");
  });
});
