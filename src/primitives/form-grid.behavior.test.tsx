// @vitest-environment happy-dom
/**
 * 用户风险:字段宽度若随同行邻居与轨道数变化(行尾补格),短字段被拉长、放得下的三个字段拆成两行、上下行列边对不齐;
 * 宿主把列改成固定列数(`repeat(2, 1fr)`)时 8 项与 4 项的分组列线不同;跨列大于可用列数会生成隐式列把表单挤出容器;
 * 间距写死像素就不跟「行距」偏好走,巡检也读不到列宽与间距。
 */
import type { CSSProperties } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { BREAKPOINTS_REM as B, FORM_COLUMN_MIN_REM } from "../breakpoints";
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import {
  FORM_COLUMN_MIN,
  FORM_GRID_GAP_VAR,
  FormGrid,
  FormGridItem,
  FormSection,
  formGridSpanClass,
  useInFormGrid,
} from "./form-grid";
import { FormLayout } from "./form-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const host = () => (view as MountedView).host;
const gridBody = (id: string) => byTestId(host(), id).querySelector<HTMLElement>("[data-part='form-grid-body']") as HTMLElement;
const fieldOf = (id: string) => byTestId(host(), id).closest<HTMLElement>("[data-part='field']") as HTMLElement;
const classes = (element: Element) => element.className.split(/\s+/);

/** 容器查询类(阈值取自断点表,不在测试里再手写一份数字)。 */
const at = (rem: number, utility: string) => `@min-[${rem}rem]/workspace:${utility}`;
/** 跨度类:只作用于栅格节点的直接子项。 */
const cellAt = (rem: number, utility: string) => at(rem, `[[data-form-grid-body]>&]:${utility}`);
const PHONE = B.workspace.sm;

describe("FormGrid 列几何", () => {
  it("根节点自成 workspace 容器,带 --form-col / --form-gap 与 data-form-grid;栅格是它的子节点", async () => {
    view = await mount(<FormGrid testId="g" className="host-grid"><span /></FormGrid>);
    const root = byTestId(host(), "g");
    const body = gridBody("g");
    expect(classes(root)).toEqual(expect.arrayContaining(["easy-workspace", "w-full", "min-w-0", "host-grid"]));
    expect(root.hasAttribute("data-form-grid")).toBe(true);
    expect(root.style.getPropertyValue("--form-col")).toBe(`${FORM_COLUMN_MIN_REM}rem`);
    expect(FORM_COLUMN_MIN).toBe("12rem");
    expect(root.style.getPropertyValue("--form-gap")).toBe(FORM_GRID_GAP_VAR.md);
    // 容器查询只作用于后代:栅格必须是容器的子节点,而不是容器本身。
    expect(body.parentElement).toBe(root);
    expect(classes(body)).not.toContain("easy-workspace");
  });

  it("窄于 30rem 单列;≥ 30rem 等宽列 auto-fill、最小 C、等分拉伸铺满,行距 = 列距 = --form-gap;未标注的直接子项整行", async () => {
    view = await mount(<FormGrid testId="g"><span /></FormGrid>);
    const body = classes(gridBody("g"));
    expect(body).toEqual(
      expect.arrayContaining([
        "grid",
        "grid-cols-1",
        "gap-[var(--form-gap)]",
        at(PHONE, "grid-cols-[repeat(auto-fill,minmax(var(--form-col),1fr))]"),
        at(PHONE, "[:where(&>*)]:col-span-full"),
      ]),
    );
    // 没有固定列数 / dense:列数只由 C 与容器宽决定;整行项跨满全部列即容器全宽,不再单独拉宽。
    expect(body.join(" ")).not.toMatch(/grid-cols-(?:2|3|4|12)\b|dense|100cqw/);
  });

  it("间距三档走「行距」偏好变量;宿主 style 可改写变量", async () => {
    view = await mount(
      <>
        <FormGrid gap="sm" testId="sm"><span /></FormGrid>
        <FormGrid gap="lg" testId="lg" style={{ "--form-col": "7rem", width: "40rem" } as CSSProperties}><span /></FormGrid>
      </>,
    );
    expect(byTestId(host(), "sm").style.getPropertyValue("--form-gap")).toBe("var(--ui-gap-sm,4px)");
    const lg = byTestId(host(), "lg");
    expect(lg.style.getPropertyValue("--form-gap")).toBe("var(--ui-gap-lg,8px)");
    expect(lg.style.getPropertyValue("--form-col")).toBe("7rem");
    expect(lg.style.width).toBe("40rem");
  });

  it("跨度 = 列数:1 / 2 / full 整行;缺省 1;窄于 30rem 不加跨列类;没有别的档位", () => {
    expect(formGridSpanClass(1).split(" ")).toEqual([cellAt(PHONE, "col-span-1")]);
    expect(formGridSpanClass(2).split(" ")).toEqual([cellAt(PHONE, "col-span-2")]);
    expect(formGridSpanClass("full").split(" ")).toEqual([cellAt(PHONE, "col-span-full")]);
    expect(formGridSpanClass(undefined)).toBe(formGridSpanClass(1));
    for (const span of [1, 2, "full"] as const) {
      expect(formGridSpanClass(span), String(span)).not.toMatch(/(^|\s)col-span-|w-auto|100cqw/);
    }
  });
});

describe("FormGrid 里的 Field", () => {
  it("直接子项按 span 取类并带 data-form-span,缺省 1;源码顺序不变;没有补格写的行内跨度", async () => {
    view = await mount(
      <FormGrid testId="g">
        <Field label="数量"><Input data-test-id="qty" /></Field>
        <Field label="客户名称" span={2}><Input data-test-id="name" /></Field>
        <Field label="备注" span="full"><Input data-test-id="note" /></Field>
      </FormGrid>,
    );
    expect(classes(fieldOf("qty"))).toContain(cellAt(PHONE, "col-span-1"));
    expect(fieldOf("qty").getAttribute("data-form-span")).toBe("1");
    expect(classes(fieldOf("name"))).toContain(cellAt(PHONE, "col-span-2"));
    expect(fieldOf("name").getAttribute("data-form-span")).toBe("2");
    expect(classes(fieldOf("note"))).toContain(cellAt(PHONE, "col-span-full"));
    expect(fieldOf("note").getAttribute("data-form-span")).toBe("full");
    const order = Array.from(gridBody("g").children).map((node) => node.querySelector("input")?.getAttribute("data-test-id"));
    expect(order).toEqual(["qty", "name", "note"]);
    for (const cell of Array.from(gridBody("g").children) as HTMLElement[]) {
      expect(cell.style.gridColumn).toBe("");
      expect(cell.hasAttribute("data-form-span-pref")).toBe(false);
    }
  });

  it("占宽只作用于栅格节点的直接子项:宿主自己包的 div 里的 Field 类还在,但选择器不命中(不在宿主网格里跨出隐式列)", async () => {
    view = await mount(
      <FormLayout testId="layout">
        <Field label="名称"><Input data-test-id="direct" /></Field>
        <div className="grid grid-cols-2">
          <Field label="备注" span="full"><Input data-test-id="wrapped" /></Field>
        </div>
      </FormLayout>,
    );
    const body = byTestId(host(), "layout").querySelector("[data-part='form-layout-body']") as HTMLElement;
    expect(body.hasAttribute("data-form-grid-body")).toBe(true);
    for (const span of [1, 2, "full"] as const) {
      for (const cls of formGridSpanClass(span).split(" ")) expect(cls, String(span)).toContain("[[data-form-grid-body]>&]:");
    }
    expect(fieldOf("direct").matches("[data-form-grid-body]>*")).toBe(true);
    expect(fieldOf("wrapped").matches("[data-form-grid-body]>*")).toBe(false);
  });

  it("标签在左的字段一律整行(字段宽含标签列,设置行);top 不受影响", async () => {
    view = await mount(
      <FormGrid>
        <Field label="数量" span={1} labelPlacement="start"><Input data-test-id="qty" /></Field>
        <Field label="名称" span={2} labelPlacement="start"><Input data-test-id="name" /></Field>
        <Field label="数量"><Input data-test-id="top" /></Field>
      </FormGrid>,
    );
    for (const id of ["qty", "name"]) {
      expect(classes(fieldOf(id)), id).toContain(cellAt(PHONE, "col-span-full"));
      expect(fieldOf(id).getAttribute("data-form-span"), id).toBe("full");
    }
    expect(classes(fieldOf("top"))).toContain(cellAt(PHONE, "col-span-1"));
  });

  it("FormLayout labelPlacement=start 时区内字段同样整行", async () => {
    view = await mount(
      <FormLayout labelPlacement="start">
        <Field label="数量"><Input data-test-id="qty" /></Field>
      </FormLayout>,
    );
    expect(classes(fieldOf("qty"))).toContain(cellAt(PHONE, "col-span-full"));
  });

  it("栅格外的 Field 不带跨列类", async () => {
    view = await mount(<Field label="备注" span="full"><Input data-test-id="bare" /></Field>);
    expect(fieldOf("bare").className).not.toContain("col-span");
  });

  it("FormLayout 与 FormGrid 是同一套列", async () => {
    view = await mount(
      <FormLayout testId="layout">
        <Field label="数量"><Input data-test-id="qty" /></Field>
      </FormLayout>,
    );
    const root = byTestId(host(), "layout");
    expect(root.hasAttribute("data-form-grid")).toBe(true);
    expect(root.style.getPropertyValue("--form-col")).toBe(FORM_COLUMN_MIN);
    expect(classes(fieldOf("qty"))).toContain(cellAt(PHONE, "col-span-1"));
  });
});

function ScopeProbe({ id }: { id: string }) {
  return <span data-test-id={id} data-in-grid={String(useInFormGrid())} />;
}

describe("FormGridItem 与嵌套", () => {
  it("非字段子项缺省整行,可写 span;栅格外是普通 div", async () => {
    view = await mount(
      <>
        <FormGrid>
          <FormGridItem testId="notice" className="host-item"><p>提示</p></FormGridItem>
          <FormGridItem span={1} testId="short"><span /></FormGridItem>
        </FormGrid>
        <FormGridItem testId="bare"><span /></FormGridItem>
      </>,
    );
    const item = (id: string) => byTestId(host(), id);
    expect(item("notice").getAttribute("data-part")).toBe("form-grid-item");
    expect(classes(item("notice"))).toEqual(expect.arrayContaining(["min-w-0", cellAt(PHONE, "col-span-full"), "host-item"]));
    expect(classes(item("short"))).toContain(cellAt(PHONE, "col-span-1"));
    expect(item("notice").getAttribute("data-form-span")).toBe("full");
    expect(item("bare").className).toBe("min-w-0");
  });

  it("FormGridItem 里的内容不再是栅格格子;里面再嵌 FormGrid 才重新上栅格", async () => {
    view = await mount(
      <FormGrid>
        <ScopeProbe id="direct" />
        <FormGridItem>
          <ScopeProbe id="in-item" />
          <Field label="备注"><Input data-test-id="in-item-field" /></Field>
          <FormGrid testId="inner">
            <ScopeProbe id="nested" />
          </FormGrid>
        </FormGridItem>
      </FormGrid>,
    );
    expect(byTestId(host(), "direct").dataset.inGrid).toBe("true");
    expect(byTestId(host(), "in-item").dataset.inGrid).toBe("false");
    expect(fieldOf("in-item-field").className).not.toContain("col-span");
    expect(byTestId(host(), "nested").dataset.inGrid).toBe("true");
  });

  it("直接嵌在栅格里的 FormGrid 没有跨度类(零优先级缺省 = 整行),内层列与外层同一个 C", async () => {
    view = await mount(
      <FormGrid testId="outer">
        <FormGrid testId="inner"><span /></FormGrid>
      </FormGrid>,
    );
    const inner = byTestId(host(), "inner");
    expect(inner.className).not.toContain("col-span");
    expect(inner.style.getPropertyValue("--form-col")).toBe(byTestId(host(), "outer").style.getPropertyValue("--form-col"));
  });

  it("栅格外 useInFormGrid 为 false", async () => {
    view = await mount(<ScopeProbe id="outside" />);
    expect(byTestId(host(), "outside").dataset.inGrid).toBe("false");
  });
});

describe("FormSection filters 槽", () => {
  it("plain / card 两种表面透传 filters 到标题行左侧(紧跟标题之后、操作之前)", async () => {
    view = await mount(
      <>
        <FormSection
          title="价格明细"
          filters={<button type="button" data-test-id="plain-filter">仅看有效</button>}
          actions={<button type="button" data-test-id="plain-action">新增</button>}
          testId="sec-plain"
        >
          <span>正文</span>
        </FormSection>
        <FormSection
          surface="card"
          title="结算条件"
          filters={<button type="button" data-test-id="card-filter">含税</button>}
          actions={<button type="button" data-test-id="card-action">同步</button>}
          testId="sec-card"
        >
          <span>正文</span>
        </FormSection>
      </>,
    );
    const plainRow = byTestId(host(), "sec-plain").querySelector<HTMLElement>("[data-part='form-section-row']")!;
    expect(Array.from(plainRow.children).map((el) => el.getAttribute("data-part"))).toEqual([
      "form-section-heading",
      "form-section-filters",
      "form-section-trailing",
    ]);
    expect(plainRow.querySelector("[data-part='form-section-filters']")?.contains(byTestId(host(), "plain-filter"))).toBe(true);
    const cardRow = byTestId(host(), "sec-card").querySelector<HTMLElement>("[data-part='card-row']")!;
    expect(Array.from(cardRow.children).map((el) => el.getAttribute("data-part"))).toEqual([
      "card-heading",
      "card-filters",
      "card-trailing",
    ]);
    expect(cardRow.querySelector("[data-part='card-filters']")?.contains(byTestId(host(), "card-filter"))).toBe(true);
  });

  it("仅传 filters(无 title)也渲染标题带并在 plain 表面保留正文顶部间距", async () => {
    view = await mount(
      <>
        <FormSection filters={<button type="button" data-test-id="only-plain-filter">有效</button>} testId="only-plain">
          <span>正文</span>
        </FormSection>
        <FormSection surface="card" filters={<button type="button" data-test-id="only-card-filter">有效</button>} testId="only-card">
          <span>正文</span>
        </FormSection>
      </>,
    );
    const plain = byTestId(host(), "only-plain");
    expect(plain.querySelector("[data-part='form-section-filters']")?.contains(byTestId(host(), "only-plain-filter"))).toBe(true);
    expect(classes(plain.querySelector("[data-part='form-section-grid']")!)).toContain("pt-[var(--ui-gap-md,16px)]");
    const card = byTestId(host(), "only-card");
    expect(card.querySelector("[data-part='card-header']")).not.toBeNull();
    expect(card.querySelector("[data-part='card-filters']")?.contains(byTestId(host(), "only-card-filter"))).toBe(true);
  });
});
