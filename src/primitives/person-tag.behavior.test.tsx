// @vitest-environment happy-dom
/**
 * 用户风险:
 * 1. 头像自带全名替代文字,若不对读屏隐藏,读屏会把同一人名连读两遍;
 * 2. 恰好超出 1 人时折叠成「+1」反而多占空间且多一次交互;max < 1 时若不钳制到 1 会把全部人都藏起来;
 * 3. 可点击卡片内使用 text 模式时若出现可聚焦元素,会造成嵌套交互;
 * 4. 隐藏人员在 popover(键盘聚焦 / 触屏点按)与 text(sr-only)两种模式下都必须可达。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PersonTag, PersonTagGroup, type PersonTagItem } from "./person-tag";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const SAMPLE_PEOPLE: readonly PersonTagItem[] = [
  { key: "p1", name: "张三" },
  { key: "p2", name: "李四" },
  { key: "p3", name: "王小明" },
  { key: "p4", name: "赵敏" },
  { key: "p5", name: "陈晨" },
];

function elementAccessibleLabels(el: Element): string[] {
  return [el.getAttribute("aria-label"), el.getAttribute("alt")]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));
}

/** 收集节点下对读屏可见的文本与可访问名称(跳过 aria-hidden="true" 子树),用于断言每个姓名只播报一次。 */
function accessibleFragments(root: Element): string[] {
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent?.trim();
      if (value) out.push(value);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.getAttribute("aria-hidden") === "true") return;
    out.push(...elementAccessibleLabels(el));
    for (const child of Array.from(el.childNodes)) walk(child);
  };
  walk(root);
  return out;
}

const FOCUSABLE_SELECTOR =
  'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"]';

describe("PersonTag", () => {
  it("头像对读屏隐藏,每个姓名只被播报一次(文字头像与图片头像均如此)", async () => {
    view = await mount(<PersonTag name="王小明" testId="tag" />);
    const tag = byTestId(view.host, "tag");
    expect(accessibleFragments(tag)).toEqual(["王小明"]);
    expect(byTestId(view.host, "tag-avatar").textContent).toBe("明");

    await view.rerender(<PersonTag name="王小明" avatarUrl="https://example.com/a.png" testId="tag" />);
    expect(accessibleFragments(byTestId(view.host, "tag"))).toEqual(["王小明"]);
  });

  it("状态通过 StatusBadge 以文字呈现,默认 muted 色调,支持指定色调", async () => {
    view = await mount(<PersonTag name="张三" status={{ label: "待处理" }} testId="tag" />);
    const badge = byTestId(view.host, "tag-status");
    expect(badge.getAttribute("data-part")).toBe("status-badge");
    expect(badge.getAttribute("data-kind")).toBe("archived");
    expect(badge.textContent).toBe("待处理");

    await view.rerender(<PersonTag name="张三" status={{ label: "已通过", tone: "success" }} testId="tag" />);
    const updated = byTestId(view.host, "tag-status");
    expect(updated.getAttribute("data-kind")).toBe("success");
    expect(updated.textContent).toBe("已通过");
  });

  it("长姓名截断且标签不超过容器宽度", async () => {
    view = await mount(<PersonTag name="示例审批人超长姓名测试" testId="tag" />);
    const tag = byTestId(view.host, "tag");
    const nameNode = byTestId(view.host, "tag-name");
    expect(tag.className).toContain("h-6");
    expect(tag.className).toContain("max-w-full");
    expect(tag.className).toContain("min-w-0");
    expect(nameNode.className).toContain("truncate");
  });

  it("窄容器(100px)下状态也可收缩截断并给出全文浮层,同时姓名保留至少两字宽且读屏可读全文", async () => {
    const descWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
    const descClient = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.textContent === "等待人工复核" ? 72 : 28;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.textContent === "等待人工复核" ? 22 : 28;
      },
    });

    try {
      view = await mount(
        <div style={{ width: 100 }}>
          <PersonTag name="王小明" status={{ label: "等待人工复核" }} testId="tag" />
        </div>,
      );
      const tag = byTestId(view.host, "tag");
      const nameWrap = byTestId(view.host, "tag-name").parentElement!;
      const badge = byTestId(view.host, "tag-status");
      const statusWrap = badge.parentElement!;
      const statusText = badge.firstElementChild as HTMLElement;

      // 姓名至少保留 2em 宽;状态外层可收缩,徽标受容器限制且内部文本截断。
      expect(nameWrap.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-[2em]", "shrink-[999]"]));
      expect(statusWrap.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-0", "shrink"]));
      expect(badge.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-0", "max-w-full"]));
      expect(statusText.className.split(/\s+/)).toContain("truncate");
      expect(statusText.getAttribute("data-truncated")).toBe("true");
      expect(accessibleFragments(tag)).toEqual(["王小明", "等待人工复核"]);

      // 聚焦被截断的状态文本时,通过库的说明浮层展示完整状态文案。
      await act(async () => statusText.focus());
      const tooltip = document.querySelector<HTMLElement>('[role="tooltip"]');
      expect(tooltip).not.toBeNull();
      expect(tooltip!.textContent).toBe("等待人工复核");
    } finally {
      if (descWidth) Object.defineProperty(HTMLElement.prototype, "scrollWidth", descWidth);
      if (descClient) Object.defineProperty(HTMLElement.prototype, "clientWidth", descClient);
    }
  });
});

describe("PersonTagGroup 折叠规则与列表结构", () => {
  it("渲染为可换行的 ul/li 列表;恰好隐藏 1 人时直接展示,不出现 +1", async () => {
    view = await mount(<PersonTagGroup people={SAMPLE_PEOPLE.slice(0, 4)} max={3} testId="group" />);
    const list = byTestId(view.host, "group");
    expect(list.tagName).toBe("UL");
    expect(list.className).toContain("flex-wrap");
    expect(list.querySelectorAll(":scope > li")).toHaveLength(4);
    expect(list.querySelector('[data-part="person-tag-more"]')).toBeNull();
  });

  it("超出 max+1 时折叠剩余人员为 +N", async () => {
    view = await mount(<PersonTagGroup people={SAMPLE_PEOPLE} max={3} testId="group" />);
    const list = byTestId(view.host, "group");
    expect(list.querySelectorAll(":scope > li")).toHaveLength(4);
    const more = byTestId(view.host, "group-more");
    expect(more.textContent).toBe("+2");
    expect(more.getAttribute("aria-label")).toBe("另有 2 人");
  });

  it("max 小于 1 时按 1 计,且同样遵守不出现 +1 的规则", async () => {
    // 2 人 + max=0(按 1 计):恰好隐藏 1 人,直接展示 2 人
    view = await mount(<PersonTagGroup people={SAMPLE_PEOPLE.slice(0, 2)} max={0} testId="group" />);
    expect(byTestId(view.host, "group").querySelectorAll(":scope > li")).toHaveLength(2);
    expect(byTestId(view.host, "group").querySelector('[data-part="person-tag-more"]')).toBeNull();

    // 3 人 + max=-2(按 1 计):展示 1 人 + "+2"
    await view.rerender(<PersonTagGroup people={SAMPLE_PEOPLE.slice(0, 3)} max={-2} testId="group" />);
    expect(byTestId(view.host, "group").querySelectorAll(":scope > li")).toHaveLength(2);
    expect(byTestId(view.host, "group-more").textContent).toBe("+2");
  });
});

describe("PersonTagGroup popover 模式", () => {
  it("键盘聚焦与触屏点按都能打开浮层,浮层内以列表展示隐藏人员且每个姓名只播报一次", async () => {
    view = await mount(<PersonTagGroup people={SAMPLE_PEOPLE} max={3} testId="group" />);
    const trigger = byTestId(view.host, "group-more");
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.getAttribute("aria-label")).toBe("另有 2 人");

    // 键盘聚焦打开
    await act(async () => trigger.focus());
    const panel = document.querySelector<HTMLElement>('[data-test-id="group-more-content"]');
    expect(panel).not.toBeNull();
    const overflowList = panel!.querySelector("ul");
    expect(overflowList).not.toBeNull();
    expect(overflowList!.querySelectorAll(":scope > li")).toHaveLength(2);
    expect(accessibleFragments(overflowList!)).toEqual(["赵敏", "陈晨"]);

    // Escape 关闭
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.querySelector('[data-test-id="group-more-content"]')).toBeNull();

    // 触屏点按打开
    await act(async () => {
      trigger.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const touchPanel = document.querySelector<HTMLElement>('[data-test-id="group-more-content"]');
    expect(touchPanel).not.toBeNull();
    expect(touchPanel!.textContent).toContain("赵敏");
    expect(touchPanel!.textContent).toContain("陈晨");
  });

  it("支持英文 locale 与自定义 labels 覆盖", async () => {
    view = await mount(<PersonTagGroup people={SAMPLE_PEOPLE} max={3} locale="en" testId="group" />);
    expect(byTestId(view.host, "group-more").getAttribute("aria-label")).toBe("2 more");

    await view.rerender(
      <PersonTagGroup people={SAMPLE_PEOPLE} max={3} labels={{ more: (n) => `其余 ${n} 位审批人` }} testId="group" />,
    );
    expect(byTestId(view.host, "group-more").getAttribute("aria-label")).toBe("其余 2 位审批人");
  });
});

describe("PersonTagGroup text 模式", () => {
  it("纯文字 +N 对读屏隐藏,隐藏姓名放进 sr-only,且整组没有任何可聚焦元素", async () => {
    view = await mount(
      <PersonTagGroup
        people={[
          { key: "p1", name: "张三" },
          { key: "p2", name: "李四" },
          { key: "p3", name: "王小明" },
          { key: "p4", name: "赵敏", status: { label: "已通过", tone: "success" } },
          { key: "p5", name: "陈晨" },
        ]}
        max={3}
        overflow="text"
        testId="group"
      />,
    );
    const group = byTestId(view.host, "group");
    const more = byTestId(view.host, "group-more");
    expect(more.tagName).toBe("SPAN");
    expect(more.textContent).toBe("+2");
    expect(more.getAttribute("aria-hidden")).toBe("true");

    // 没有任何可聚焦元素
    expect(group.querySelectorAll(FOCUSABLE_SELECTOR)).toHaveLength(0);

    // 读屏可达全部可见与隐藏姓名,且每个姓名只出现一次
    const fragments = accessibleFragments(group);
    expect(fragments).toEqual(["张三", "李四", "王小明", "另有 2 人：赵敏（已通过）、陈晨"]);
  });

  it("text 模式下即便姓名与状态发生视觉截断也不产生可聚焦元素", async () => {
    const descWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
    const descClient = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 200 });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 60 });
    try {
      const peopleWithStatus: readonly PersonTagItem[] = [
        { key: "p1", name: "王小明", status: { label: "等待人工复核" } },
        ...SAMPLE_PEOPLE.slice(1),
      ];
      view = await mount(<PersonTagGroup people={peopleWithStatus} max={3} overflow="text" testId="group" />);
      const group = byTestId(view.host, "group");
      expect(group.querySelectorAll(FOCUSABLE_SELECTOR)).toHaveLength(0);
    } finally {
      if (descWidth) Object.defineProperty(HTMLElement.prototype, "scrollWidth", descWidth);
      if (descClient) Object.defineProperty(HTMLElement.prototype, "clientWidth", descClient);
    }
  });

  it("可聚焦卡片内的 text 模式同时截断姓名与状态时,只有姓名弹出浮层,状态仅 CSS 截断不重叠", async () => {
    const descWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
    const descClient = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 120 });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 30 });
    try {
      view = await mount(
        <button type="button" data-test-id="card" style={{ width: 100 }}>
          <PersonTagGroup
            people={[{ key: "p1", name: "王小明", status: { label: "等待人工复核" } }]}
            overflow="text"
            testId="group"
          />
        </button>,
      );
      const card = byTestId(view.host, "card");
      const group = byTestId(view.host, "group");
      const statusText = group.querySelector<HTMLElement>('[data-part="status-badge"] > span')!;

      expect(statusText.className.split(/\s+/)).toContain("truncate");
      expect(statusText.hasAttribute("data-truncated")).toBe(false);
      expect(accessibleFragments(group)).toEqual(["王小明", "等待人工复核"]);

      // 键盘聚焦卡片:仅打开 1 个浮层且只包含姓名,不会与状态浮层互相遮挡。
      await act(async () => card.focus());
      const tooltipsOnFocus = document.querySelectorAll<HTMLElement>('[role="tooltip"]');
      expect(tooltipsOnFocus).toHaveLength(1);
      expect(tooltipsOnFocus[0]!.textContent).toBe("王小明");

      // 失焦后悬停卡片:同样只出现姓名的单个浮层。
      await act(async () => card.blur());
      await act(async () => {
        card.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true, pointerType: "mouse" }));
      });
      const tooltipsOnHover = document.querySelectorAll<HTMLElement>('[role="tooltip"]');
      expect(tooltipsOnHover).toHaveLength(1);
      expect(tooltipsOnHover[0]!.textContent).toBe("王小明");
    } finally {
      if (descWidth) Object.defineProperty(HTMLElement.prototype, "scrollWidth", descWidth);
      if (descClient) Object.defineProperty(HTMLElement.prototype, "clientWidth", descClient);
    }
  });
});
