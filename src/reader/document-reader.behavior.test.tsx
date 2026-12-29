// @vitest-environment happy-dom
/**
 * 用户风险:命中计数与实际标出的位置对不上;F3 在阅读器外也被拦下(抢了浏览器查找);换显示方式后当前命中指向不存在的标记;
 * 宿主每次渲染新建同内容的关键词数组,当前命中被拨回第一处;译文缺失时对照列重复原文、命中重复计数;
 * HTML 段落(上下标)里的命中标不出来;权利要求号 / 从属缩进错乱;长文没有跳过视口外渲染。
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Button } from "../primitives/button";
import { Card, CardBody } from "../primitives/card";
import { DocumentReader, type DocumentReaderProps, type DocumentSection } from "./index";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let main: HTMLElement;
let root: Root;
let scrolled: Element[];
const originalScrollIntoView = Element.prototype.scrollIntoView;

const SECTIONS: readonly DocumentSection[] = [
  {
    key: "abstract",
    title: "摘要",
    paragraphs: [{ id: "a1", text: "本发明公开了一种热管散热器模组的制造方法,热管散热器经真空钎焊成型。" }],
  },
  {
    key: "claims",
    title: "权利要求",
    paragraphs: [
      { id: "c1", kind: "claim", text: "一种复合热管散热器的制造方法,其特征在于包括以下步骤。" },
      { id: "c2", kind: "claim", dependsOn: [1], text: "根据权利要求1所述的方法,其特征在于钎焊温度为600–650℃。" },
      { id: "c3", kind: "claim", dependsOn: [2], text: "根据权利要求2所述的方法,其特征在于散热基板为均热板。" },
    ],
  },
];

const TRANSLATION: readonly DocumentSection[] = [
  { key: "abstract", title: "Abstract", paragraphs: [{ id: "a1", text: "A fabrication method of a heat pipe radiator module." }] },
  { key: "claims", title: "Claims", paragraphs: [{ id: "c1", text: "A fabrication method of a composite heat pipe radiator." }] },
];

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  scrolled = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolled.push(this);
  };
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
  main = document.createElement("main");
  main.style.overflowY = "auto";
  document.body.append(main);
  root = createRoot(main);
});

afterEach(() => {
  act(() => root.unmount());
  main.remove();
  Element.prototype.scrollIntoView = originalScrollIntoView;
  vi.unstubAllGlobals();
});

function show(props: Partial<DocumentReaderProps> = {}) {
  act(() => {
    root.render(<DocumentReader sections={SECTIONS} testId="doc" locale="zh-CN" {...props} />);
  });
}

function q<T extends HTMLElement = HTMLElement>(testId: string): T {
  const element = main.querySelector<T>(`[data-test-id="${testId}"]`);
  if (!element) throw new Error(`missing ${testId}`);
  return element;
}

function marks(): HTMLElement[] {
  return [...main.querySelectorAll<HTMLElement>('[data-part="reader-hit"]')];
}

function activeMark(): HTMLElement | null {
  return main.querySelector<HTMLElement>('[data-part="reader-hit"][data-active]');
}

function click(testId: string) {
  act(() => q(testId).click());
}

function press(key: string, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  act(() => {
    document.dispatchEvent(event);
  });
  return event;
}

function pointerDown(target: EventTarget) {
  act(() => {
    target.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
}

describe("DocumentReader 结构", () => {
  it("分节标题、目录锚点、权利要求号与从属缩进", () => {
    show();
    expect(q("doc").getAttribute("role")).toBe("region");
    expect(q("doc").getAttribute("aria-label")).toBe("正文");
    expect(q("doc-section-claims").querySelector("h3")?.textContent).toBe("权利要求");
    expect(q("doc-nav-claims").getAttribute("href")).toBe(`#${q("doc-section-claims").id}`);
    const claims = [...main.querySelectorAll<HTMLElement>('[data-part="reader-claim"]')];
    expect(claims.map((claim) => claim.dataset.claimDepth)).toEqual(["0", "1", "2"]);
    const numbers = [...main.querySelectorAll('[data-part="reader-claim-number"]')].map((node) => node.textContent);
    expect(numbers).toEqual(["1.", "2.", "3."]);
  });

  it("单节不显示目录;分节标题升格为卡片标题带(左侧标题、右侧工具栏),正文间距 gap-3 且不再重复画 h3", () => {
    show({ sections: SECTIONS.slice(0, 1) });
    expect(main.querySelector('[data-test-id="doc-nav"]')).toBeNull();
    expect(main.querySelector('[data-test-id="doc-mode"]')).toBeNull();
    expect(main.querySelector('[data-test-id="doc-hit-counter"]')).toBeNull();
    const body = main.querySelector<HTMLElement>('[data-part="reader-body"]')!;
    expect(body.className.split(/\s+/)).toContain("gap-3");
    const header = main.querySelector<HTMLElement>('[data-part="card-header"]');
    expect(header).not.toBeNull();
    expect(header?.dataset.divider).toBe("true");
    expect(header?.className.split(/\s+/)).toEqual(expect.arrayContaining(["-mt-1.5", "pt-1.5"]));
    const title = header?.querySelector<HTMLElement>('[data-part="card-title"]');
    expect(title?.tagName).toBe("H3");
    expect(title?.textContent).toBe("摘要");
    const section = q("doc-section-abstract");
    expect(section.getAttribute("aria-labelledby")).toBe(title?.id);
    expect(section.querySelector("h3")).toBeNull();
  });

  it("filters:单节无导航透传到 BlockHeader 左侧筛选槽(紧跟标题、在右侧工具之前);多节放工具栏最左", () => {
    show({
      sections: SECTIONS.slice(0, 1),
      filters: <button type="button" data-test-id="doc-filter">仅看重点</button>,
      actions: <Button testId="doc-copy">复制</Button>,
    });
    const row = main.querySelector<HTMLElement>('[data-part="card-row"]')!;
    expect(Array.from(row.children).map((el) => el.getAttribute("data-part"))).toEqual([
      "card-heading",
      "card-filters",
      "card-trailing",
    ]);
    expect(row.querySelector('[data-part="card-filters"]')?.contains(q("doc-filter"))).toBe(true);
    expect(row.querySelector('[data-part="card-trailing"]')?.contains(q("doc-copy"))).toBe(true);
    show({
      sections: SECTIONS,
      filters: <button type="button" data-test-id="doc-multi-filter">仅看权利要求</button>,
    });
    expect(q("doc-toolbar").contains(q("doc-multi-filter"))).toBe(true);
  });

  it("单节嵌在 Card 内时标题带通栏出血且保持吸顶,sm 卡片不强画分隔线;切换模式更新标题;多节工具栏保持原尺寸", () => {
    act(() => {
      root.render(
        <Card>
          <CardBody>
            <DocumentReader
              sections={SECTIONS.slice(0, 1)}
              translation={TRANSLATION.slice(0, 1)}
              highlight={["热管散热器"]}
              actions={<Button testId="host-act">复制</Button>}
              testId="doc"
              locale="zh-CN"
            />
          </CardBody>
        </Card>,
      );
    });
    const header = main.querySelector<HTMLElement>('[data-part="card-header"]')!;
    expect(header.className).toContain("sticky");
    expect(header.className).toContain("top-[var(--easy-section-nav-top,0px)]");
    expect(header.className).toContain("-mx-[var(--ui-card-pad,16px)]");
    expect(header.className).toContain("px-[var(--ui-card-pad,16px)]");
    expect(q("host-act").className.split(/\s+/)).toContain("h-6");
    const actionSlot = header.querySelector<HTMLElement>('[data-part="card-action"]')!;
    expect(actionSlot.contains(q("doc-toolbar"))).toBe(true);
    expect(actionSlot.contains(q("doc-mode"))).toBe(true);
    expect(actionSlot.contains(q("doc-hit-counter"))).toBe(true);
    expect(actionSlot.contains(q("doc-actions"))).toBe(true);
    expect(q("doc-section-abstract").querySelector("h3")).toBeNull();
    act(() => q("doc-mode").querySelector<HTMLElement>('[data-mode="translation"]')!.click());
    expect(header.querySelector('[data-part="card-title"]')?.textContent).toBe("Abstract");
    expect(q("doc").dataset.mode).toBe("translation");

    act(() => {
      root.render(
        <Card size="sm">
          <CardBody>
            <DocumentReader sections={SECTIONS.slice(0, 1)} testId="doc" locale="zh-CN" />
          </CardBody>
        </Card>,
      );
    });
    const smHeader = main.querySelector<HTMLElement>('[data-part="card-header"]')!;
    expect(smHeader.hasAttribute("data-divider")).toBe(false);
    expect(smHeader.className.split(/\s+/)).toEqual(expect.arrayContaining(["-mt-1.5", "py-1.5"]));

    show({ actions: <Button testId="multi-act">重译</Button> });
    expect(q("multi-act").className.split(/\s+/)).toContain("h-8");
  });
});

describe("DocumentReader 命中导航", () => {
  it("计数先报总数,下一个定位到第 1 处并滚动,循环到头", () => {
    show({ highlight: ["热管散热器"] });
    expect(marks()).toHaveLength(3);
    expect(q("doc-hit-counter").textContent).toBe("3 处");
    expect(activeMark()).toBeNull();
    click("doc-next-hit");
    expect(q("doc-hit-counter").textContent).toBe("1/3");
    expect(activeMark()?.dataset.hitIndex).toBe("0");
    expect(scrolled.at(-1)).toBe(activeMark());
    click("doc-prev-hit");
    expect(q("doc-hit-counter").textContent).toBe("3/3");
    click("doc-next-hit");
    expect(q("doc-hit-counter").textContent).toBe("1/3");
  });

  it("上一个先定位到最后一处;无匹配时按钮不可用", () => {
    show({ highlight: ["均热板"] });
    click("doc-prev-hit");
    expect(q("doc-hit-counter").textContent).toBe("1/1");
    show({ highlight: ["其他词汇"] });
    expect(q("doc-hit-counter").textContent).toBe("无匹配");
    expect(q<HTMLButtonElement>("doc-next-hit").disabled).toBe(true);
  });

  it("F3 / Shift+F3 只在点按过阅读器内部后接管", () => {
    show({ highlight: ["热管散热器"] });
    const outside = document.createElement("button");
    document.body.append(outside);
    pointerDown(outside);
    expect(press("F3").defaultPrevented).toBe(false);
    expect(q("doc-hit-counter").textContent).toBe("3 处");
    pointerDown(q("doc-section-claims"));
    expect(press("F3").defaultPrevented).toBe(true);
    press("F3");
    expect(q("doc-hit-counter").textContent).toBe("2/3");
    press("F3", { shiftKey: true });
    expect(q("doc-hit-counter").textContent).toBe("1/3");
    expect(press("F3", { ctrlKey: true }).defaultPrevented).toBe(false);
    outside.remove();
  });

  it("同内容的新关键词数组不重置当前命中;换关键词回到未定位", () => {
    show({ highlight: ["热管散热器"] });
    click("doc-next-hit");
    click("doc-next-hit");
    show({ highlight: ["热管散热器"] });
    expect(q("doc-hit-counter").textContent).toBe("2/3");
    show({ highlight: ["方法"] });
    expect(q("doc-hit-counter").textContent).toBe("4 处");
  });

  it("全角 / 大小写折叠后命中", () => {
    show({ sections: [{ key: "d", title: "说明书", paragraphs: [{ id: "d1", text: "Radiator 与 RADIATOR 及 ｒａｄｉａｔｏｒ" }] }], highlight: ["radiator"] });
    expect(marks().map((mark) => mark.textContent)).toEqual(["Radiator", "RADIATOR", "ｒａｄｉａｔｏｒ"]);
  });
});

describe("DocumentReader 原文 / 译文 / 对照", () => {
  it("非受控切换;译文模式用译文标题,缺译文的段落显示原文并标注", () => {
    show({ translation: TRANSLATION });
    act(() => q("doc-mode").querySelector<HTMLElement>('[data-mode="translation"]')!.click());
    expect(q("doc").dataset.mode).toBe("translation");
    expect(q("doc-section-claims").querySelector("h3")?.textContent).toBe("Claims");
    const c2 = main.querySelector('[data-paragraph-id="c2"]')!;
    expect(c2.querySelector('[data-part="reader-untranslated"]')?.textContent).toBe("暂无译文");
    expect(c2.textContent).toContain("钎焊温度");
  });

  it("对照模式两列;缺译文时右列只写「暂无译文」,命中不重复计", () => {
    show({ translation: TRANSLATION, defaultMode: "parallel", highlight: ["钎焊温度", "radiator"] });
    const c2 = main.querySelector('[data-paragraph-id="c2"]')!;
    const right = c2.querySelector('[data-side="translation"]')!;
    expect(right.textContent).toBe("暂无译文");
    expect(q("doc-hit-counter").textContent).toBe("3 处");
    const a1 = main.querySelector('[data-paragraph-id="a1"]')!;
    expect(a1.querySelector('[data-side="translation"]')?.getAttribute("lang")).toBeNull();
  });

  it("受控:只通知不改写", () => {
    const onModeChange = vi.fn();
    show({ translation: TRANSLATION, mode: "original", onModeChange });
    act(() => q("doc-mode").querySelector<HTMLElement>('[data-mode="parallel"]')!.click());
    expect(onModeChange).toHaveBeenCalledWith("parallel");
    expect(q("doc").dataset.mode).toBe("original");
  });

  it("宿主区间按侧标出,lang 落到各列", () => {
    show({
      translation: TRANSLATION,
      defaultMode: "parallel",
      lang: { original: "zh-CN", translation: "en" },
      highlight: [{ paragraphId: "a1", side: "translation", start: 2, end: 13 }],
    });
    expect(marks().map((mark) => mark.textContent)).toEqual(["fabrication"]);
    expect(marks()[0]?.closest("[data-side]")?.getAttribute("lang")).toBe("en");
  });
});

describe("DocumentReader HTML 段落与长文", () => {
  it("HTML 段落里跨标签的命中逐段标出、序号相同", () => {
    const sections: DocumentSection[] = [
      { key: "d", title: "说明书", paragraphs: [{ id: "d1", text: "型号为R2B4的散热片", html: "型号为R<sub>2</sub>B<sub>4</sub>的散热片" }] },
    ];
    show({ sections, highlight: ["R2B4"] });
    const pieces = marks();
    expect(pieces.map((mark) => mark.textContent).join("")).toBe("R2B4");
    expect(new Set(pieces.map((mark) => mark.dataset.hitIndex))).toEqual(new Set(["0"]));
    expect(main.querySelector("sub")?.textContent).toBe("2");
  });

  it("段落数超过阈值时视口外跳过渲染,DOM 仍完整", () => {
    const paragraphs = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, text: `【000${i}】散热片` }));
    show({ sections: [{ key: "d", title: "说明书", paragraphs }], virtualizeAfter: 3 });
    expect(q("doc").hasAttribute("data-virtualized")).toBe(true);
    const rows = [...main.querySelectorAll<HTMLElement>('[data-part="reader-paragraph"]')];
    expect(rows).toHaveLength(4);
    expect((rows[0]?.style as unknown as Record<string, string>).contentVisibility).toBe("auto");
  });

  it("英文文案", () => {
    show({ locale: "en", highlight: ["方法"] });
    expect(q("doc").getAttribute("aria-label")).toBe("Document");
    expect(q("doc-hit-counter").textContent).toBe("4 matches");
  });
});

describe("DocumentReader 段落标注与动作", () => {
  const NOTED: readonly DocumentSection[] = [
    {
      key: "abstract",
      title: "Abstract",
      paragraphs: [{ id: "a1", text: "A fabrication method.", notes: { translation: { label: "待复核", tone: "warning", title: "术语未命中词表" } } }],
    },
    { key: "claims", title: "Claims", paragraphs: [{ id: "c1", text: "A method." }] },
  ];
  const ORIGINAL_NOTED: readonly DocumentSection[] = [
    { ...SECTIONS[0]!, paragraphs: [{ ...SECTIONS[0]!.paragraphs[0]!, notes: { original: { label: "OCR" } } }] },
    SECTIONS[1]!,
  ];

  function notes(): HTMLElement[] {
    return [...main.querySelectorAll<HTMLElement>('[data-part="reader-note"]')];
  }

  function cellOf(paragraphId: string, side: string): HTMLElement {
    return main.querySelector<HTMLElement>(`[data-paragraph-id="${paragraphId}"] [data-side="${side}"]`)!;
  }

  async function keyOn(target: Element, keyName: string) {
    await act(async () => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
    });
  }

  it("标注按侧显示:原文模式只有原文侧,译文 / 对照模式在译文列;缺译文的列不标", () => {
    show({ sections: ORIGINAL_NOTED, translation: NOTED });
    expect(notes().map((note) => note.dataset.label)).toEqual(["OCR"]);
    show({ sections: ORIGINAL_NOTED, translation: NOTED, mode: "translation" });
    expect(notes().map((note) => note.dataset.label)).toEqual(["待复核"]);
    expect(notes()[0]?.dataset.tone).toBe("warning");
    show({ sections: ORIGINAL_NOTED, translation: NOTED, mode: "parallel" });
    expect(notes().map((note) => note.closest("[data-side]")?.getAttribute("data-side"))).toEqual(["original", "translation"]);
    expect(cellOf("c2", "translation").querySelector('[data-part="reader-note"]')).toBeNull();
  });

  it("标注不进正文文字(选中复制不带),读屏按阅读顺序读到;title 经 HoverCard 可聚焦查看", () => {
    show({ translation: NOTED, mode: "translation" });
    const cell = cellOf("a1", "translation");
    const note = cell.querySelector<HTMLElement>('[data-part="reader-note"]')!;
    expect(note.textContent).toBe("");
    expect(note.getAttribute("role")).toBe("img");
    expect(note.getAttribute("aria-label")).toBe("待复核");
    expect(note.className).toContain("select-none");
    expect(note.getAttribute("tabindex")).toBe("0");
    expect(document.getElementById(note.getAttribute("aria-describedby")!)?.textContent).toBe("术语未命中词表");
    expect(cell.querySelector('[data-part="reader-paragraph-text"]')?.textContent).toBe("A fabrication method.");
  });

  it("「⋯」读屏名带节与序号,并经 aria-describedby 读出本侧标注", () => {
    show({ translation: NOTED, mode: "parallel", paragraphActions: () => [{ key: "retry", label: "重新翻译", onSelect: vi.fn() }] });
    const trigger = q("doc-p-a1-translation-actions");
    expect(trigger.getAttribute("aria-label")).toBe("段落操作：摘要第 1 段译文");
    expect(document.getElementById(trigger.getAttribute("aria-describedby")!)?.getAttribute("aria-label")).toBe("待复核");
    expect(q("doc-p-c1-original-actions").getAttribute("aria-label")).toBe("段落操作：权利要求第 1 段原文");
    expect(q("doc-p-c1-original-actions").hasAttribute("aria-describedby")).toBe(false);
  });

  it("菜单懒挂载:悬停 / 聚焦前没有菜单实例,动作清空时槽位保留、正文不重挂", () => {
    const paragraphActions = vi.fn(() => [{ key: "retry", label: "重新翻译", onSelect: vi.fn() }]);
    show({ sections: SECTIONS.slice(0, 1), translation: TRANSLATION, mode: "translation", paragraphActions });
    const trigger = q("doc-p-a1-translation-actions");
    expect(trigger.hasAttribute("id")).toBe(false);
    const text = cellOf("a1", "translation").querySelector('[data-part="reader-paragraph-text"]')!;
    show({ sections: SECTIONS.slice(0, 1), translation: TRANSLATION, mode: "translation", paragraphActions: () => [] });
    expect(main.querySelector('[data-part="reader-paragraph-actions"]')).toBeNull();
    expect(cellOf("a1", "translation").querySelector('[data-part="reader-paragraph-aside"] span[aria-hidden="true"]')).not.toBeNull();
    expect(cellOf("a1", "translation").querySelector('[data-part="reader-paragraph-text"]')).toBe(text);
  });

  it("只有返回了动作的段落 / 侧显示「⋯」,读屏名「段落操作」", () => {
    const paragraphActions = (paragraph: { id: string }, side: string) =>
      paragraph.id === "a1" && side === "translation" ? [{ key: "retry", label: "重新翻译", onSelect: vi.fn() }] : [];
    show({ translation: TRANSLATION, mode: "parallel", paragraphActions });
    const triggers = [...main.querySelectorAll<HTMLElement>('[data-part="reader-paragraph-actions"] button')];
    expect(triggers).toHaveLength(1);
    expect(triggers[0]?.getAttribute("aria-label")).toBe("段落操作：摘要第 1 段译文");
    expect(triggers[0]?.dataset.testId).toBe("doc-p-a1-translation-actions");
    expect(cellOf("c1", "translation").querySelector('[data-part="reader-paragraph-actions"]')).toBeNull();
    expect(triggers[0]?.className).toContain("pointer-fine:group-hover/reader-cell:opacity-100");
  });

  it("键盘打开菜单、空格选中:onSelect 收到原文段落与侧;置灰项不回调", async () => {
    const onRetry = vi.fn();
    const onDrop = vi.fn();
    const paragraphActions = () => [
      { key: "retry", label: "重新翻译", onSelect: onRetry },
      { key: "drop", label: "删除译文", onSelect: onDrop, disabled: true, danger: true },
    ];
    show({ sections: SECTIONS.slice(0, 1), translation: TRANSLATION, mode: "translation", paragraphActions });
    const trigger = q("doc-p-a1-translation-actions");
    await keyOn(trigger, "ArrowDown");
    const item = document.querySelector<HTMLElement>('[data-test-id="doc-p-a1-translation-actions-item-retry"]')!;
    expect(document.activeElement).toBe(item);
    const blocked = document.querySelector<HTMLElement>('[data-test-id="doc-p-a1-translation-actions-item-drop"]')!;
    expect(blocked.getAttribute("aria-disabled")).toBe("true");
    await act(async () => blocked.click());
    expect(onDrop).not.toHaveBeenCalled();
    await keyOn(item, " ");
    expect(onRetry).toHaveBeenCalledWith(SECTIONS[0]!.paragraphs[0], "translation");
    expect(document.activeElement).toBe(trigger);
  });

  it("英文读屏名", () => {
    show({ locale: "en", paragraphActions: () => [{ key: "copy", label: "Copy", onSelect: vi.fn() }] });
    expect(main.querySelector('[data-part="reader-paragraph-actions"] button')?.getAttribute("aria-label")).toBe("Paragraph actions: 摘要 ¶1, Original");
  });
});
