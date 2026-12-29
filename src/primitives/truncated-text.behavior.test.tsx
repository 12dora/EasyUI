// @vitest-environment happy-dom
/**
 * 用户风险:被省略的名称看不到全文(键盘用户更是无从得知);反过来,没截断的文字也出浮层、进 Tab 序列,
 * 会让键盘用户在一屏统计卡里多按几十次 Tab。这里钉住「只在真被截断时」才给浮层与 tabIndex。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dialog } from "./dialog";
import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { StatCard } from "./stat-card";
import { TruncatedText } from "./truncated-text";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const restores: Array<() => void> = [];

/** happy-dom 不排版:给 HTMLElement 原型装上固定尺寸,模拟内容比容器宽 / 高。 */
function fakeSize(sizes: { scrollWidth?: number; clientWidth?: number; scrollHeight?: number; clientHeight?: number }) {
  for (const [key, value] of Object.entries(sizes)) {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
    restores.push(() => {
      if (original) Object.defineProperty(HTMLElement.prototype, key, original);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    });
  }
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  while (restores.length) restores.pop()?.();
});

function text(testId: string): HTMLElement {
  const node = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!node) throw new Error(`缺少节点 ${testId}`);
  return node;
}

const tooltip = (testId: string) => document.body.querySelector(`[data-test-id='${testId}-tooltip']`);

describe("TruncatedText 截断判定", () => {
  it("没截断:无 tabIndex、聚焦不出浮层,单行用 truncate", async () => {
    fakeSize({ scrollWidth: 80, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<TruncatedText testId="t">短名称</TruncatedText>);
    const node = text("t");
    expect(node.hasAttribute("tabindex")).toBe(false);
    expect(node.className.split(/\s+/)).toContain("truncate");
    await act(async () => node.focus());
    expect(tooltip("t")).toBeNull();
  });

  it("单行被截断:tabIndex=0,键盘聚焦显示全文浮层(role=tooltip),失焦关闭", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(
      <TruncatedText testId="t" aria-describedby="own">
        华东区重点客户与渠道运营部
      </TruncatedText>,
    );
    const node = text("t");
    expect(node.getAttribute("tabindex")).toBe("0");
    expect(node.getAttribute("data-truncated")).toBe("true");
    await act(async () => node.focus());
    const pop = tooltip("t");
    expect(pop?.getAttribute("role")).toBe("tooltip");
    expect(pop?.textContent).toBe("华东区重点客户与渠道运营部");
    // 读屏从文本本身读到全文:不另挂说明,宿主自己的 describedby 原样保留。
    expect(node.getAttribute("aria-describedby")).toBe("own");
    await act(async () => node.blur());
    expect(tooltip("t")).toBeNull();
  });

  it("截断后的 tab 停靠点带 role=group(不是无语义的可聚焦 span);没截断无 role;宿主 role 优先", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<TruncatedText testId="t">华东区重点客户与渠道运营部</TruncatedText>);
    expect(text("t").getAttribute("role")).toBe("group");
    await view.unmount();
    view = await mount(<TruncatedText testId="t" role="note">华东区重点客户与渠道运营部</TruncatedText>);
    expect(text("t").getAttribute("role")).toBe("note");
    await view.unmount();
    fakeSize({ scrollWidth: 80, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<TruncatedText testId="t">短名称</TruncatedText>);
    expect(text("t").hasAttribute("role")).toBe(false);
  });

  it("多行截断:lines=2 用 line-clamp-2,按高度判断", async () => {
    fakeSize({ scrollWidth: 100, clientWidth: 100, scrollHeight: 60, clientHeight: 40 });
    view = await mount(
      <TruncatedText lines={2} testId="t">
        很长的说明文字
      </TruncatedText>,
    );
    const node = text("t");
    expect(node.className.split(/\s+/)).toContain("line-clamp-2");
    expect(node.className.split(/\s+/)).not.toContain("truncate");
    expect(node.getAttribute("tabindex")).toBe("0");
  });

  it("环境没有 ResizeObserver 也能渲染并量一次", async () => {
    const original = globalThis.ResizeObserver;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = undefined;
    restores.push(() => {
      globalThis.ResizeObserver = original;
    });
    fakeSize({ scrollWidth: 300, clientWidth: 100 });
    view = await mount(<TruncatedText testId="t">长文本</TruncatedText>);
    expect(text("t").getAttribute("tabindex")).toBe("0");
  });
});

describe("TruncatedText 宿主", () => {
  it("StatCard 的标题行与文本值:截断时可聚焦,不再用 title(标题行整行一个停顿、一个浮层)", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<StatCard label="所属部门名称很长很长" value="华东区重点客户与渠道运营部" valueVariant="text" testId="dept" />);
    const card = text("dept");
    const label = card.querySelector<HTMLElement>("[data-part='label']");
    const value = card.querySelector<HTMLElement>("[data-part='value-number']");
    expect(label?.getAttribute("tabindex")).toBe("0");
    expect(label?.hasAttribute("title")).toBe(false);
    expect(value?.getAttribute("tabindex")).toBe("0");
    expect(value?.hasAttribute("title")).toBe(false);
  });

  it("Dialog 里:第一次 Esc 只关全文浮层,对话框不关;第二次 Esc 关对话框", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    let closed = 0;
    view = await mount(
      <Dialog open onClose={() => (closed += 1)} title="详情">
        <TruncatedText testId="t">华东区重点客户与渠道运营部</TruncatedText>
      </Dialog>,
    );
    await act(async () => text("t").focus());
    expect(tooltip("t")).not.toBeNull();
    const esc = () => act(async () => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    await esc();
    expect(tooltip("t")).toBeNull();
    expect(closed).toBe(0);
    await esc();
    expect(closed).toBe(1);
  });
});

describe("TruncatedText focusable={false}", () => {
  it("focusable={false}:在按钮里不可聚焦(无嵌套交互),全文浮层跟随按钮的聚焦与悬停", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(
      <button type="button" data-test-id="pill">
        <TruncatedText focusable={false} testId="t">
          华东区重点客户与渠道运营部
        </TruncatedText>
      </button>,
    );
    const node = text("t");
    const pill = text("pill");
    expect(node.hasAttribute("tabindex")).toBe(false);
    expect(node.getAttribute("data-truncated")).toBe("true");
    expect(node.className).not.toContain("focus-visible:ring-2");
    expect(pill.querySelectorAll("[tabindex]")).toHaveLength(0);
    await act(async () => pill.focus());
    expect(tooltip("t")?.textContent).toBe("华东区重点客户与渠道运营部");
    expect(node.hasAttribute("aria-describedby")).toBe(false);
    await act(async () => pill.blur());
    expect(tooltip("t")).toBeNull();
    await act(async () => {
      pill.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    });
    expect(tooltip("t")).not.toBeNull();
  });

  it("focusable={false} 且没截断:不出浮层", async () => {
    fakeSize({ scrollWidth: 80, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(
      <button type="button" data-test-id="pill">
        <TruncatedText focusable={false} testId="t">
          短
        </TruncatedText>
      </button>,
    );
    await act(async () => text("pill").focus());
    expect(tooltip("t")).toBeNull();
    expect(text("t").hasAttribute("data-truncated")).toBe(false);
  });
});

describe("TruncatedText 接线与状态", () => {
  it("与 HoverCard 同一套接线:触屏点按切换;鼠标悬停开、移进浮层不关、离开后延迟关", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<TruncatedText testId="t">华东区重点客户与渠道运营部</TruncatedText>);
    const node = text("t");
    const tap = async () => {
      await act(async () => {
        node.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        node.focus();
        node.click();
      });
    };
    await tap();
    expect(tooltip("t")).not.toBeNull();
    await tap();
    expect(tooltip("t")).toBeNull();
    await act(async () => node.blur());

    vi.useFakeTimers();
    try {
      await act(async () => {
        node.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
      });
      const tip = tooltip("t") as HTMLElement;
      expect(tip).not.toBeNull();
      await act(async () => {
        node.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: document.body }));
        tip.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
        vi.advanceTimersByTime(500);
      });
      expect(tooltip("t")).not.toBeNull();
      await act(async () => {
        tip.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: document.body }));
        vi.advanceTimersByTime(500);
      });
      expect(tooltip("t")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("宿主自己的 onFocus / onClick 保留,不被浮层接线覆盖", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    const onFocus = vi.fn();
    const onClick = vi.fn();
    view = await mount(
      <TruncatedText testId="t" onFocus={onFocus} onClick={onClick}>
        华东区重点客户与渠道运营部
      </TruncatedText>,
    );
    const node = text("t");
    await act(async () => node.focus());
    await act(async () => node.click());
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(tooltip("t")).not.toBeNull();
  });
});

describe("TruncatedText 祖先触屏与收起", () => {
  it("focusable={false}:可交互祖先上触屏点按也切换全文浮层", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(
      <button type="button" data-test-id="pill">
        <TruncatedText focusable={false} testId="t">
          华东区重点客户与渠道运营部
        </TruncatedText>
      </button>,
    );
    const pill = text("pill");
    // 真机顺序:pointerdown 的离散更新在 click 之前已提交,所以分两次 act(点的是按钮内边距,不在文本 span 里)。
    const tap = async () => {
      await act(async () => {
        pill.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      });
      await act(async () => {
        pill.focus();
        pill.click();
      });
    };
    await tap();
    expect(tooltip("t")).not.toBeNull();
    await tap();
    expect(tooltip("t")).toBeNull();
    await tap();
    expect(tooltip("t")).not.toBeNull();
  });

  it("开着时不再截断:浮层关上;之后再被截断也不会自己弹出来", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<TruncatedText testId="t">华东区重点客户与渠道运营部</TruncatedText>);
    await act(async () => text("t").focus());
    expect(tooltip("t")).not.toBeNull();
    while (restores.length) restores.pop()?.();
    fakeSize({ scrollWidth: 80, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    await view.rerender(<TruncatedText testId="t">华东区</TruncatedText>);
    expect(tooltip("t")).toBeNull();
    while (restores.length) restores.pop()?.();
    fakeSize({ scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    await view.rerender(<TruncatedText testId="t">华东区重点客户与渠道运营部</TruncatedText>);
    expect(text("t").getAttribute("data-truncated")).toBe("true");
    expect(tooltip("t")).toBeNull();
  });
});
