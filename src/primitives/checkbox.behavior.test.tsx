// @vitest-environment happy-dom
/**
 * User risk: 勾选项的说明以前只能用 InfoTooltip,读屏听到两个同名控件(勾选框与 ⓘ 同叫「自动续期」),
 * 说明也没挂到勾选框上;点说明按钮还可能顺带切换勾选。这里钉住 `help`(与 Field 同一浮层与接线)、
 * aria-describedby、testId,以及勾选 / 禁用的基本行为。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { Checkbox } from "./checkbox";
import { ControlSizeProvider } from "../control-size";
import { Field } from "./field";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function boxOf(host: ParentNode): HTMLInputElement {
  const box = host.querySelector("input[type='checkbox']");
  if (!(box instanceof HTMLInputElement)) throw new Error("Missing checkbox");
  return box;
}

function tooltip(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-test-id='renew-help-content']");
}

/** `help` 的浮层按需加载(React.lazy):挂载后等动态 import 落地再断言 ?。 */
async function mountHelp(node: Parameters<typeof mount>[0]): Promise<MountedView> {
  const mounted = await mount(node);
  await act(async () => {
    await import("./field-help");
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return mounted;
}

async function renderHelp() {
  const onChange = vi.fn();
  view = await mountHelp(<Checkbox label="自动续期" help="到期前 7 天自动续一年" testId="renew" onChange={onChange} />);
  return { host: view.host, box: boxOf(view.host), button: byTestId(view.host, "renew-help") as HTMLButtonElement, onChange };
}

describe("Checkbox 几何", () => {
  it("视觉盒 16px(size-4),触控热区仍走 easy-hit;栅格控件槽里不被拉伸", async () => {
    view = await mount(<Checkbox label="记住我" />);
    const box = boxOf(view.host);
    expect(box.className).toContain("size-4");
    expect(box.className).not.toContain("size-3.5");
    expect(box.className).toContain("easy-hit");
    expect(view.host.querySelector("label")?.className).toContain("justify-self-start");
  });
});

describe("Checkbox 基本行为", () => {
  it("label 包住勾选框,点文字切换;checked 受控", async () => {
    const onChange = vi.fn();
    view = await mount(<Checkbox label="自动续期" checked={false} onChange={onChange} />);
    const label = view.host.querySelector("label") as HTMLLabelElement;

    expect(label.contains(boxOf(view.host))).toBe(true);
    await act(async () => (label.querySelector("span") as HTMLElement).click());
    expect(onChange).toHaveBeenCalledTimes(1);

    await view.rerender(<Checkbox label="自动续期" checked onChange={onChange} />);
    expect(boxOf(view.host).checked).toBe(true);
  });

  it("禁用:勾选框 disabled,外层带禁用外观,点击不触发 onChange", async () => {
    const onChange = vi.fn();
    view = await mount(<Checkbox label="自动续期" disabled onChange={onChange} />);
    const box = boxOf(view.host);

    expect(box.disabled).toBe(true);
    expect(view.host.querySelector("label")?.className).toContain("cursor-not-allowed");
    await act(async () => box.click());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("没有 label 时只渲染勾选框本身(由外部标签命名)", async () => {
    view = await mount(<Checkbox id="agree" aria-label="同意" />);
    expect(view.host.firstElementChild).toBe(boxOf(view.host));
    expect(boxOf(view.host).id).toBe("agree");
  });
});

describe("Checkbox testId", () => {
  it("testId 渲染在勾选框上,不在外层;与原生 data-test-id 同给时 testId 优先", async () => {
    view = await mount(<Checkbox label="自动续期" testId="renew" data-test-id="raw" />);
    expect(boxOf(view.host).getAttribute("data-test-id")).toBe("renew");
    expect(view.host.querySelector("label")?.getAttribute("data-test-id")).toBeNull();
  });

  it("help 的 ? 为 `${testId}-help`,浮层为 `${testId}-help-content`", async () => {
    const { button } = await renderHelp();
    expect(button.tagName).toBe("BUTTON");
    await act(async () => button.focus());
    expect(tooltip()).not.toBeNull();
  });
});

describe("Checkbox help", () => {
  it("? 在 <label> 外:点它只开说明,不切换勾选", async () => {
    const { host, button, onChange } = await renderHelp();
    expect(host.querySelector("label")?.contains(button)).toBe(false);
    expect(button.querySelector("svg[data-icon='help']")).not.toBeNull();

    await act(async () => button.click());
    expect(tooltip()?.getAttribute("role")).toBeNull();
    expect(tooltip()?.textContent).toBe("到期前 7 天自动续一年");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("读屏:? 名为「说明：自动续期」,不与勾选框同名;说明正文常驻并挂到勾选框的 aria-describedby", async () => {
    const { box, button } = await renderHelp();
    const describedBy = box.getAttribute("aria-describedby") ?? "";
    const node = document.getElementById(describedBy) as HTMLElement;

    expect(button.getAttribute("aria-label")).toBe("说明：自动续期");
    expect(node.hidden).toBe(true);
    expect(node.textContent).toBe("到期前 7 天自动续一年");
    expect(button.getAttribute("aria-describedby")).toBe(describedBy);
  });

  it("宿主给的 aria-describedby 保留,排在说明之后;给了 id 时说明节点为 `${id}-check-help`", async () => {
    view = await mount(<Checkbox id="renew" label="自动续期" help="说明" aria-describedby="renew-note" />);
    expect(boxOf(view.host).getAttribute("aria-describedby")).toBe("renew-check-help renew-note");
  });

  it("descriptionId 指定说明节点 id;宿主 aria-describedby 排在其后", async () => {
    view = await mount(<Checkbox label="自动续期" help="说明" descriptionId="renew-desc" aria-describedby="host-note" />);
    expect(boxOf(view.host).getAttribute("aria-describedby")).toBe("renew-desc host-note");
    expect(document.getElementById("renew-desc")).not.toBeNull();
  });

  it("放在 <Field htmlFor={id} help> 里:勾选框说明与 Field 说明的 id 不相撞", async () => {
    view = await mount(
      <Field label="续期" help="字段说明" htmlFor="renew">
        <Checkbox id="renew" label="自动续期" help="勾选项说明" />
      </Field>,
    );
    expect(document.querySelectorAll("[id='renew-help']")).toHaveLength(1);
    expect(document.getElementById("renew-check-help")?.textContent).toBe("勾选项说明");
  });

  it("Escape 关闭;en 下 ? 名为 About <label>", async () => {
    const { button } = await renderHelp();
    await act(async () => button.focus());
    await act(async () => {
      button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(tooltip()).toBeNull();
    await view?.unmount();

    view = await mountHelp(
      <UiLocaleProvider locale="en">
        <Checkbox label="Auto renew" help="Renews 7 days before expiry" testId="en" />
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "en-help").getAttribute("aria-label")).toBe("About Auto renew");
    await view.unmount();

    view = await mountHelp(<Checkbox label="Auto renew" help="说明" locale="en" testId="loc" />);
    expect(byTestId(view.host, "loc-help").getAttribute("aria-label")).toBe("About Auto renew");
  });

  it("没有 label 时 help 是类型错误", () => {
    // @ts-expect-error help 只能与 label 同给
    const element = <Checkbox aria-label="自动续期" help="说明" />;
    expect(element).toBeTruthy();
  });

  it("行最小高跟随控件尺寸(Field size → ControlSizeProvider):sm 24 / lg 40px", async () => {
    view = await mount(
      <>
        <ControlSizeProvider size="sm"><Checkbox label="显示" testId="sm" /></ControlSizeProvider>
        <Field label="选项" size="lg"><Checkbox label="显示" testId="lg" /></Field>
      </>,
    );
    expect(byTestId(view.host, "sm").closest("label")!.className).toContain("min-h-6");
    expect(byTestId(view.host, "lg").closest("label")!.className).toContain("min-h-10");
  });

  it("禁用时只有勾选框与文字各淡化一次,外层 <label> 不叠透明度", async () => {
    view = await mount(<Checkbox label="显示" disabled testId="off" />);
    const row = byTestId(view.host, "off").closest("label")!;
    expect(row.className).not.toMatch(/(^|\s)opacity-/);
    expect(row.querySelector("span")!.className).toContain("opacity-50");
  });

  it("行高默认 min-h-8,调用方给了 min-h-* 时让位(不靠生成顺序覆盖)", async () => {
    view = await mount(<Checkbox label="显示" testId="dense" wrapperClassName="min-h-0 w-full" />);
    const row = byTestId(view.host, "dense").closest("label")!;
    expect(row.className).toContain("min-h-0");
    expect(row.className).not.toContain("min-h-8");
    await view.unmount();
    view = await mount(<Checkbox label="显示" testId="plain" />);
    expect(byTestId(view.host, "plain").closest("label")!.className).toContain("min-h-8");
  });
});
