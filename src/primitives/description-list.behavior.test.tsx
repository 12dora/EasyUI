// @vitest-environment happy-dom
/**
 * 用户风险:详情页名值对各页自拼 —— 空值显示成空白、合计不醒目、页头事实行塞徽标。
 * 统一 dl 语义;空值占位跟随 TableDefaultsProvider;2 列 / 跨行 / 横向换行 / 合计强调。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TableDefaultsProvider } from "../table-defaults";
import { CaptionLink, DescriptionList, type DescriptionItem } from "./description-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const ITEMS: DescriptionItem[] = [
  { key: "owner", label: "负责人", value: "王小明" },
  { key: "region", label: "区域", value: null },
  { key: "note", label: "备注", value: "季度复核", span: 2 },
  { key: "total", label: "合计", value: "¥1,200.00", emphasize: true },
];

describe("DescriptionList", () => {
  it("dl 语义:每项 div 包 dt + dd,带 testId", async () => {
    view = await mount(<DescriptionList items={ITEMS} testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.tagName).toBe("DL");
    const item = byTestId(view.host, "d-item-owner");
    expect(item.tagName).toBe("DIV");
    expect(item.querySelector("dt")?.textContent).toBe("负责人");
    expect(item.querySelector("dd")?.textContent).toBe("王小明");
  });

  it("horizontal 缺省:2 列(44rem 档)、名左值右(21rem 档)、名列走 token(只作兜底,不在根上赋值),窄容器堆叠", async () => {
    view = await mount(<DescriptionList items={ITEMS} testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.getAttribute("data-layout")).toBe("horizontal");
    expect(root.className).toContain("grid-cols-1");
    expect(root.className).toContain("dl-h2col:grid-cols-2");
    expect(root.className).not.toContain("dl-2col:grid-cols-2");
    expect(root.className).not.toContain("--description-label-width:");
    expect(root.className).not.toMatch(/\bws-/);
    expect(byTestId(view.host, "d-item-owner").className).toContain("dl-hrow:flex-row");
    expect(byTestId(view.host, "d-item-owner").querySelector("dt")?.className).toContain("dl-hrow:w-[var(--description-label-width,8rem)]");
    expect(byTestId(view.host, "d-item-owner").querySelector("dd")?.className).toContain("dl-hrow:flex-1");
    expect(byTestId(view.host, "d-item-note").className).toContain("dl-h2col:col-span-2");
    expect(byTestId(view.host, "d-item-owner").className).not.toContain("col-span-2");
  });

  it("grid:名上值下两列,按清单自身宽度切列", async () => {
    view = await mount(<DescriptionList items={ITEMS} layout="grid" testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.getAttribute("data-layout")).toBe("grid");
    expect(root.className).toContain("dl-2col:grid-cols-2");
    expect(byTestId(view.host, "d-item-owner").className).toContain("flex-col");
    expect(byTestId(view.host, "d-item-owner").className).not.toContain("dl-row:flex-row");
  });

  it("两列清单 / 规格表外包一层自身尺寸容器 .easy-dl,className 落在外包层;单列不包,className 在 dl 上", async () => {
    view = await mount(
      <>
        <DescriptionList items={ITEMS} className="mt-2" testId="g" />
        <DescriptionList items={ITEMS} variant="bordered" columns={1} testId="b" />
        <DescriptionList items={ITEMS} title="基本信息" testId="t" />
        <DescriptionList items={ITEMS} layout="grid" columns={1} className="mt-3" testId="c" />
        <DescriptionList items={ITEMS} layout="inline" testId="i" />
      </>,
    );
    for (const id of ["g", "b", "t-list"]) {
      const dl = byTestId(view.host, id);
      expect(dl.tagName).toBe("DL");
      expect(dl.parentElement?.className.split(" ")).toEqual(expect.arrayContaining(["easy-dl", "w-full", "min-w-0"]));
    }
    // 容器量的是宿主排版的元素:宿主类(定位 / 限宽)在外包层,不在内层 dl
    expect(byTestId(view.host, "g").parentElement?.className).toContain("mt-2");
    expect(byTestId(view.host, "g").className).not.toContain("mt-2");
    expect(byTestId(view.host, "c").className).toContain("mt-3");
    for (const id of ["c", "i"]) expect(byTestId(view.host, id).parentElement?.classList.contains("easy-dl")).toBe(false);
  });

  it("stack 与 columns=1 不出 2 列", async () => {
    view = await mount(
      <>
        <DescriptionList items={ITEMS} layout="stack" testId="s" />
        <DescriptionList items={ITEMS} layout="grid" columns={1} testId="c" />
      </>,
    );
    expect(byTestId(view.host, "s").className).not.toContain("grid-cols-2");
    expect(byTestId(view.host, "c").className).not.toContain("grid-cols-2");
    expect(byTestId(view.host, "c-item-note").className).not.toContain("col-span-2");
  });

  it("inline sm:横向换行,名值同一基线", async () => {
    view = await mount(<DescriptionList items={ITEMS} layout="inline" size="sm" testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.className).toContain("flex-wrap");
    expect(root.getAttribute("data-size")).toBe("sm");
    expect(byTestId(view.host, "d-item-owner").className).toContain("items-baseline");
  });

  it("空值显示占位:缺省「—」,跟随 Provider,fallback 优先", async () => {
    view = await mount(
      <>
        <DescriptionList items={ITEMS} testId="a" />
        <TableDefaultsProvider emptyPlaceholder="-">
          <DescriptionList items={ITEMS} testId="b" />
          <DescriptionList items={ITEMS} fallback="未填" testId="c" />
        </TableDefaultsProvider>
      </>,
    );
    const dd = (id: string) => byTestId(view!.host, `${id}-item-region`).querySelector("dd span");
    expect(dd("a")?.textContent).toBe("—");
    expect(dd("a")?.className).toContain("text-ink-faint");
    expect(dd("b")?.textContent).toBe("-");
    expect(dd("c")?.textContent).toBe("未填");
  });

  it("值里的链接是 caption,CaptionLink 是 link/xs,不超过值", async () => {
    view = await mount(
      <DescriptionList
        items={[
          { key: "approval", label: "审批", value: <a href="#dingtalk">查看审批</a> },
          { key: "fill", label: "说明", value: <CaptionLink href="#edit">填写</CaptionLink> },
        ]}
        testId="d"
      />,
    );
    const link = byTestId(view.host, "d-item-approval").querySelector("a")!;
    expect(link.parentElement?.className).toContain("[&_a]:text-caption");
    const caption = byTestId(view.host, "d-item-fill").querySelector("a,button")!;
    expect(caption.textContent).toBe("填写");
    expect(caption.className).toContain("text-caption");
  });

  it("emphasize:合计值加大加粗、等宽数字", async () => {
    view = await mount(<DescriptionList items={ITEMS} testId="d" />);
    const dd = byTestId(view.host, "d-item-total").querySelector("dd");
    expect(dd?.className).toContain("text-section-title");
    expect(dd?.className).toContain("font-semibold");
    expect(dd?.className).toContain("tabular-nums");
    expect(byTestId(view.host, "d-item-owner").querySelector("dd")?.className).not.toContain("font-semibold");
  });
});

describe("DescriptionList sm 间距", () => {
  it("sm 的行缝 / 列缝也随「行距」:取 --ui-desc-* 再封顶(行 ≤ 6px、列 ≤ 16px),不写死 gap-y-1.5 / gap-x-4", async () => {
    view = await mount(
      <>
        <DescriptionList items={ITEMS} layout="stack" size="sm" testId="s" />
        <DescriptionList items={ITEMS} layout="grid" size="sm" testId="g" />
        <DescriptionList items={ITEMS} layout="pairs" size="sm" testId="p" />
        <DescriptionList items={ITEMS} layout="inline" size="sm" testId="i" />
      </>,
    );
    const ROW = "gap-y-[min(var(--ui-desc-row-gap,4px),6px)]";
    const stack = byTestId(view.host, "s").className.split(/\s+/);
    expect(stack).toContain(ROW);
    expect(stack).not.toContain("gap-y-1.5");
    const grid = byTestId(view.host, "g").className.split(/\s+/);
    expect(grid).toEqual(expect.arrayContaining([ROW, "gap-x-[min(var(--ui-desc-col-gap,12px),16px)]"]));
    expect(grid).not.toContain("gap-x-4");
    expect(byTestId(view.host, "p").className.split(/\s+/)).toContain(ROW);
    expect(byTestId(view.host, "i").className.split(/\s+/)).toContain("gap-x-[min(var(--ui-desc-col-gap,12px),20px)]");
  });
});

describe("DescriptionList 边界", () => {
  it("inline 值可折行、项宽不超过容器(手机不溢出)", async () => {
    view = await mount(<DescriptionList items={ITEMS} layout="inline" testId="d" />);
    const item = byTestId(view.host, "d-item-note");
    expect(item.className).toContain("max-w-full");
    const dd = item.querySelector("dd");
    expect(dd?.className).toContain("break-words");
    expect(dd?.className).not.toContain("whitespace-nowrap");
  });

  it("0 / false 算值,不显示占位", async () => {
    const items: DescriptionItem[] = [
      { key: "zero", label: "数量", value: 0 },
      { key: "no", label: "开关", value: false },
    ];
    view = await mount(<DescriptionList items={items} testId="d" />);
    expect(byTestId(view.host, "d-item-zero").querySelector("dd")?.textContent).toBe("0");
    expect(byTestId(view.host, "d-item-no").querySelector("dd span")).toBeNull();
  });
});

describe("DescriptionList hideOnPhone", () => {
  it("手机上隐藏的项走 max-md:hidden(与 PHONE_MEDIA_QUERY 同一断点),其余不受影响", async () => {
    const items: DescriptionItem[] = [
      { key: "customer", label: "客户", value: "示例科技" },
      { key: "owner", label: "负责人", value: "张三", hideOnPhone: true },
    ];
    view = await mount(<DescriptionList items={items} layout="inline" testId="d" />);
    const hidden = byTestId(view.host, "d-item-owner");
    expect(hidden.className).toContain("max-md:hidden");
    expect(hidden.hasAttribute("data-hide-on-phone")).toBe(true);
    expect(byTestId(view.host, "d-item-customer").className).not.toContain("hidden");
  });
});

describe("DescriptionList 标题层级", () => {
  it("缺省 h3;headingLevel 改层级(分节同样);title={false} 不出标题", async () => {
    view = await mount(
      <>
        <DescriptionList items={ITEMS} title="基本信息" testId="a" />
        <DescriptionList items={ITEMS} title="基本信息" headingLevel={4} testId="b" />
        <DescriptionList sections={[{ key: "s", title: "联系人", items: ITEMS }]} headingLevel={2} testId="c" />
        <DescriptionList items={ITEMS} title={false} testId="d" />
      </>,
    );
    expect(byTestId(view.host, "a-title").tagName).toBe("H3");
    expect(byTestId(view.host, "b-title").tagName).toBe("H4");
    expect(byTestId(view.host, "c-section-s-title").tagName).toBe("H2");
    const bare = byTestId(view.host, "d");
    expect(bare.tagName).toBe("DL");
    expect(bare.querySelector("h2, h3, h4")).toBeNull();
  });
});

describe("DescriptionList bordered + hideOnPhone", () => {
  it("补满最后一格按视口分开算:手机上隐藏项不参与奇偶", async () => {
    const items: DescriptionItem[] = [
      { key: "a", label: "甲", value: 1 },
      { key: "b", label: "乙", value: 2, hideOnPhone: true },
      { key: "c", label: "丙", value: 3 },
      { key: "d", label: "丁", value: 4 },
    ];
    view = await mount(<DescriptionList items={items} variant="bordered" testId="x" />);
    const classes = (key: string) => byTestId(view!.host, `x-item-${key}`).className.split(" ");
    // 宽视口 4 格成对,手机上 a / c / d 三格,d 落单补满。
    expect(classes("d")).toContain("max-md:dl-2col:col-span-2");
    expect(classes("d")).not.toContain("dl-2col:col-span-2");
    for (const key of ["a", "b", "c"]) expect(classes(key).some((c) => c.endsWith("col-span-2"))).toBe(false);
    await view.unmount();
    view = await mount(<DescriptionList items={items.slice(0, 3)} variant="bordered" testId="x" />);
    // 宽视口 3 格 c 落单补满;手机上 a / c 成对,不补。
    expect(classes("c")).toContain("md:dl-2col:col-span-2");
    expect(classes("c")).not.toContain("dl-2col:col-span-2");
  });
});

describe("DescriptionList pairs / bordered / inset", () => {
  it("pairs:名列自适应(上限 10rem 折行)、值占满,项用 contents 落进两轨网格", async () => {
    view = await mount(<DescriptionList items={ITEMS} layout="pairs" testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.className).toContain("grid-cols-[auto_minmax(0,1fr)]");
    expect(root.className).toContain("items-baseline");
    expect(root.className).not.toContain("grid-cols-2");
    const item = byTestId(view.host, "d-item-note");
    expect(item.className).toContain("contents");
    expect(item.className).not.toContain("col-span-2");
    expect(item.querySelector("dt")?.className).toContain("max-w-40");
  });

  it("pairs 的 hideOnPhone 仍生效", async () => {
    view = await mount(<DescriptionList items={[{ key: "a", label: "甲", value: 1, hideOnPhone: true }]} layout="pairs" testId="d" />);
    expect(byTestId(view.host, "d-item-a").className).toMatch(/\bcontents\b.*max-md:hidden/);
  });

  it("bordered:hairline 分隔的网格,名格浅底;清单窄于 18rem 名上值下、dl-row 起左右排(两列另看 dl-2col)", async () => {
    view = await mount(<DescriptionList items={ITEMS} variant="bordered" testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.getAttribute("data-variant")).toBe("bordered");
    for (const cls of ["gap-px", "bg-hairline", "border", "border-hairline", "rounded-surface", "overflow-hidden", "dl-2col:grid-cols-2"]) {
      expect(root.className.split(" ")).toContain(cls);
    }
    const item = byTestId(view.host, "d-item-owner");
    expect(item.className).toContain("flex-col");
    expect(item.className).toContain("dl-row:flex-row");
    expect(item.className).toContain("bg-paper");
    expect(item.querySelector("dt")?.className).toContain("bg-paper-subtle");
    expect(item.querySelector("dt")?.className).toContain("dl-row:w-32");
    expect(byTestId(view.host, "d-item-note").className).toContain("dl-2col:col-span-2");
  });

  it("bordered 2 列落单的最后一项补满一行;columns=1 / stack 不补", async () => {
    const items: DescriptionItem[] = [
      { key: "a", label: "甲", value: 1 },
      { key: "b", label: "乙", value: 2 },
      { key: "c", label: "丙", value: 3 },
    ];
    view = await mount(
      <>
        <DescriptionList items={items} variant="bordered" testId="x" />
        <DescriptionList items={items.slice(0, 2)} variant="bordered" testId="y" />
        <DescriptionList items={items} variant="bordered" layout="stack" testId="z" />
      </>,
    );
    expect(byTestId(view.host, "x-item-c").className).toContain("dl-2col:col-span-2");
    expect(byTestId(view.host, "x-item-b").className).not.toContain("col-span-2");
    expect(byTestId(view.host, "y-item-b").className).not.toContain("col-span-2");
    expect(byTestId(view.host, "z").className).not.toContain("grid-cols-2");
    expect(byTestId(view.host, "z-item-c").className).not.toContain("col-span-2");
  });

  it("surface=inset:浅底圆角面板加在宿主排版的那一层(两列时是外包层,单列时是 dl)", async () => {
    view = await mount(
      <>
        <DescriptionList items={ITEMS} surface="inset" size="sm" testId="d" />
        <DescriptionList items={ITEMS} surface="inset" size="sm" layout="stack" testId="s" />
      </>,
    );
    const root = byTestId(view.host, "d");
    expect(root.tagName).toBe("DL");
    const panel = root.parentElement!;
    expect(panel.classList.contains("easy-dl")).toBe(true);
    for (const cls of ["bg-paper-subtle", "rounded-surface", "p-2"]) expect(panel.className).toContain(cls);
    expect(byTestId(view.host, "s").className).toContain("bg-paper-subtle");
  });

  it("单列规格表也左右排:名值行走 dl-row(清单 ≥ 18rem),不等两列档", async () => {
    view = await mount(<DescriptionList items={ITEMS} variant="bordered" columns={1} testId="b" />);
    const item = byTestId(view.host, "b-item-owner");
    expect(item.className).toContain("dl-row:flex-row");
    expect(item.className).not.toContain("dl-2col:flex-row");
    expect(byTestId(view.host, "b").className).not.toContain("grid-cols-2");
  });
});

describe("DescriptionList 标题 / 分节", () => {
  it("title:section + h3,dl 以标题为可读名", async () => {
    view = await mount(<DescriptionList items={ITEMS} title="基本信息" surface="inset" testId="d" />);
    const root = byTestId(view.host, "d");
    expect(root.tagName).toBe("SECTION");
    expect(root.className).toContain("bg-paper-subtle");
    const title = byTestId(view.host, "d-title");
    expect(title.tagName).toBe("H3");
    expect(title.textContent).toBe("基本信息");
    const list = byTestId(view.host, "d-list");
    expect(list.tagName).toBe("DL");
    expect(list.getAttribute("aria-labelledby")).toBe(title.id);
    expect(byTestId(view.host, "d-item-owner").closest("dl")).toBe(list);
  });

  it("sections:每节一个标题 + dl,项 testId 不带节前缀", async () => {
    view = await mount(
      <DescriptionList
        variant="bordered"
        testId="d"
        sections={[
          { key: "base", title: "基本信息", items: ITEMS.slice(0, 2) },
          { key: "spec", title: "规格", items: [{ key: "weight", label: "重量", value: "2 kg" }] },
        ]}
      />,
    );
    expect(byTestId(view.host, "d").tagName).toBe("DIV");
    expect(byTestId(view.host, "d-section-base").tagName).toBe("SECTION");
    expect(byTestId(view.host, "d-section-spec-title").textContent).toBe("规格");
    const list = byTestId(view.host, "d-section-spec-list");
    expect(list.getAttribute("data-variant")).toBe("bordered");
    expect(byTestId(view.host, "d-item-weight").closest("dl")).toBe(list);
    expect(byTestId(view.host, "d-item-owner").closest("section")).toBe(byTestId(view.host, "d-section-base"));
  });

  describe("divided", () => {
    const rows = ITEMS.slice(0, 3);

    it("plain 的 horizontal / grid / stack:行缝归零,每项带上边线与上下内边距,dl 抵消首末内边距并裁掉首行线", async () => {
      for (const layout of ["horizontal", "grid", "stack"] as const) {
        view = await mount(<DescriptionList items={rows} layout={layout} divided testId="d" />);
        const root = byTestId(view.host, "d");
        expect(root.getAttribute("data-divided")).toBe("");
        expect(root.className).not.toMatch(/gap-y-/);
        expect(root.className).toContain("-mb-2");
        expect(root.className).toContain("[clip-path:inset(");
        for (const key of ["owner", "region", "note"]) {
          const item = byTestId(view.host, `d-item-${key}`);
          for (const cls of ["border-t", "border-hairline", "py-2"]) expect(item.className).toContain(cls);
        }
        await view.unmount();
      }
      view = null;
    });

    it("多列:span=2 项与其余项一样各带上边线,两列切换类不变;列缝保留", async () => {
      view = await mount(<DescriptionList items={rows} layout="grid" divided testId="d" />);
      expect(byTestId(view.host, "d").className).toContain("dl-2col:grid-cols-2");
      expect(byTestId(view.host, "d").className).toContain("gap-x-");
      expect(byTestId(view.host, "d-item-note").className).toContain("border-t");
      expect(byTestId(view.host, "d-item-note").className).toContain("dl-2col:col-span-2");
    });

    it("size=sm 用更紧的内边距与抵消量", async () => {
      view = await mount(<DescriptionList items={rows} layout="stack" size="sm" divided testId="d" />);
      expect(byTestId(view.host, "d").className).toContain("-mb-1.5");
      expect(byTestId(view.host, "d-item-owner").className).toContain("py-1.5");
    });

    it("缺省不分隔;bordered / inline / pairs 忽略 divided,DOM 与 testId 不变", async () => {
      view = await mount(<DescriptionList items={rows} testId="d" />);
      expect(byTestId(view.host, "d").hasAttribute("data-divided")).toBe(false);
      expect(byTestId(view.host, "d-item-owner").className).not.toContain("border-t");
      await view.unmount();
      for (const extra of [{ variant: "bordered" as const }, { layout: "inline" as const }, { layout: "pairs" as const }]) {
        view = await mount(<DescriptionList items={rows} divided testId="d" {...extra} />);
        const root = byTestId(view.host, "d");
        expect(root.hasAttribute("data-divided")).toBe(false);
        expect(root.className).not.toContain("clip-path");
        expect(byTestId(view.host, "d-item-owner").className).not.toContain("py-2");
        await view.unmount();
      }
      view = null;
    });

    it("分节与标题:每节的 dl 都分隔,标题不受影响", async () => {
      view = await mount(
        <DescriptionList divided testId="d" sections={[{ key: "base", title: "基本信息", items: rows.slice(0, 2) }]} />,
      );
      expect(byTestId(view.host, "d-section-base-list").getAttribute("data-divided")).toBe("");
      expect(byTestId(view.host, "d-section-base-title").className).not.toContain("border-t");
    });
  });
});
