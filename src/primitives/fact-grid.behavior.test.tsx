// @vitest-environment happy-dom
/**
 * 用户风险:卡片里的「名上值下」小事实借 StatGrid 排(卡片列缝 12px 放在卡片里面太松),或各页手写 `grid gap-y-2`
 * (不随「行距」)。FactGrid 的间距只来自描述列表那组密度变量;纯 class / DOM 契约,在这里钉住。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TableDefaultsProvider } from "../table-defaults";
import { FactGrid, type FactGridItem } from "./fact-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const ITEMS: FactGridItem[] = [
  { key: "shipped", label: "本月发货", value: "¥1,200,000", span: "full", emphasize: true },
  { key: "invoiced", label: "开票", value: "¥1,000,000" },
  { key: "received", label: "回款", value: 0 },
  { key: "overdue", label: "逾期", value: null },
];

describe("FactGrid", () => {
  it("dl 语义 + data-part=fact-grid;行缝 / 列缝取 --ui-desc-row-gap / --ui-desc-col-gap,不用卡片列缝", async () => {
    view = await mount(<FactGrid items={ITEMS} aria-label="月度汇总" className="mt-1" testId="f" />);
    const root = byTestId(view.host, "f");
    expect(root.tagName).toBe("DL");
    expect(root.getAttribute("data-part")).toBe("fact-grid");
    expect(root.getAttribute("aria-label")).toBe("月度汇总");
    const cls = classes(root);
    expect(cls).toEqual(expect.arrayContaining(["grid", "min-w-0", "grid-cols-2", "gap-y-[var(--ui-desc-row-gap,4px)]", "gap-x-[var(--ui-desc-col-gap,12px)]", "mt-1"]));
    // 不是卡片列缝,也没有写死的间距。
    expect(cls.some((c) => c.includes("--ui-gap-lg"))).toBe(false);
    expect(cls.some((c) => /^gap(-[xy])?-\d/.test(c))).toBe(false);
  });

  it("每项 div 包 dt(12px 次要色)+ dd(数字等宽),名上值下;带 testId", async () => {
    view = await mount(<FactGrid items={ITEMS} testId="f" />);
    const item = byTestId(view.host, "f-item-invoiced");
    expect(item.tagName).toBe("DIV");
    expect(item.getAttribute("data-part")).toBe("fact-grid-item");
    expect(classes(item)).toEqual(expect.arrayContaining(["flex", "flex-col", "min-w-0"]));
    expect(item.querySelector("dt")?.textContent).toBe("开票");
    expect(classes(item.querySelector("dt"))).toEqual(expect.arrayContaining(["text-caption", "text-ink-soft"]));
    expect(item.querySelector("dd")?.textContent).toBe("¥1,000,000");
    expect(classes(item.querySelector("dd"))).toEqual(expect.arrayContaining(["text-ink", "tabular-nums"]));
  });

  it("span=full 占满一行;emphasize 用 16px 半粗", async () => {
    view = await mount(<FactGrid items={ITEMS} testId="f" />);
    const head = byTestId(view.host, "f-item-shipped");
    expect(classes(head)).toContain("col-span-full");
    expect(head.getAttribute("data-span")).toBe("full");
    expect(classes(head.querySelector("dd"))).toEqual(expect.arrayContaining(["text-section-title", "font-semibold"]));
    const plain = byTestId(view.host, "f-item-invoiced");
    expect(classes(plain)).not.toContain("col-span-full");
    expect(classes(plain.querySelector("dd"))).not.toContain("font-semibold");
  });

  it("列数:缺省 2;3 / 4 列在手机上退回 2 列", async () => {
    view = await mount(
      <>
        <FactGrid items={ITEMS} testId="two" />
        <FactGrid items={ITEMS} columns={3} testId="three" />
        <FactGrid items={ITEMS} columns={4} testId="four" />
      </>,
    );
    expect(classes(byTestId(view.host, "two"))).toContain("grid-cols-2");
    expect(byTestId(view.host, "two").getAttribute("data-columns")).toBe("2");
    expect(classes(byTestId(view.host, "three"))).toEqual(expect.arrayContaining(["grid-cols-3", "max-md:grid-cols-2"]));
    expect(classes(byTestId(view.host, "four"))).toEqual(expect.arrayContaining(["grid-cols-4", "max-md:grid-cols-2"]));
  });

  it("空值显示弱化占位(跟随 TableDefaultsProvider / fallback);0 算值", async () => {
    view = await mount(
      <>
        <FactGrid items={ITEMS} testId="d" />
        <TableDefaultsProvider emptyPlaceholder="暂无">
          <FactGrid items={ITEMS} testId="p" />
        </TableDefaultsProvider>
        <FactGrid items={ITEMS} fallback="未填" testId="x" />
      </>,
    );
    const empty = byTestId(view.host, "d-item-overdue").querySelector("dd > span");
    expect(empty?.textContent).toBe("—");
    expect(classes(empty)).toContain("text-ink-faint");
    expect(byTestId(view.host, "p-item-overdue").querySelector("dd")?.textContent).toBe("暂无");
    expect(byTestId(view.host, "x-item-overdue").querySelector("dd")?.textContent).toBe("未填");
    expect(byTestId(view.host, "d-item-received").querySelector("dd")?.textContent).toBe("0");
  });
});
