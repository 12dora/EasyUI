// @vitest-environment happy-dom
/**
 * User risk: 开关是"一下就生效"的控件 —— 语义错了(不是 role=switch / aria-checked 没跟着走)
 * 读屏用户听不出当前是开是关;禁用态还能点、或者点标签文字没反应,用户会以为自己已经改了设置,
 * 其实什么都没发生。这里把这四条钉死。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖,不构成运行时的层级反向引用)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Switch } from "./switch";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function switchOf(host: ParentNode): HTMLButtonElement {
  const control = host.querySelector("[role='switch']");
  if (!(control instanceof HTMLButtonElement)) throw new Error("Missing role=switch button");
  return control;
}

/** 真实点击是 cancelable 的;label 转发也走同一条路径。 */
async function click(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

describe("Switch 语义", () => {
  it("渲染 role=switch 并把 checked 映射成 aria-checked", async () => {
    view = await mount(<Switch checked={false} onChange={() => undefined} aria-label="启用通知" />);
    const control = switchOf(view.host);

    expect(control.getAttribute("type")).toBe("button");
    expect(control.getAttribute("aria-checked")).toBe("false");
    expect(control.getAttribute("aria-label")).toBe("启用通知");

    await view.rerender(<Switch checked onChange={() => undefined} aria-label="启用通知" />);
    expect(switchOf(view.host).getAttribute("aria-checked")).toBe("true");
  });

  it("testId 渲染为开关按钮的 data-test-id;id 等按钮属性透传", async () => {
    view = await mount(<Switch checked={false} onChange={() => undefined} testId="notify-switch" id="notify" aria-label="启用通知" />);
    const control = switchOf(view.host);

    expect(control.getAttribute("data-test-id")).toBe("notify-switch");
    expect(control.id).toBe("notify");
  });

  it("带 label 时 testId 仍在按钮上(不在外层 label);与原生 data-test-id 同给时 testId 优先", async () => {
    view = await mount(
      <Switch checked={false} onChange={() => undefined} label="启用通知" testId="notify-switch" data-test-id="raw" />,
    );
    const control = switchOf(view.host);

    expect(control.getAttribute("data-test-id")).toBe("notify-switch");
    expect(view.host.querySelector("label")?.getAttribute("data-test-id")).toBeNull();
  });
});

describe("Switch 切换", () => {
  it("点击回调取反后的值", async () => {
    const onChange = vi.fn();
    view = await mount(<Switch checked={false} onChange={onChange} aria-label="启用通知" />);

    await click(switchOf(view.host));
    expect(onChange).toHaveBeenCalledWith(true);

    onChange.mockClear();
    await view.rerender(<Switch checked onChange={onChange} aria-label="启用通知" />);
    await click(switchOf(view.host));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("禁用态点不动", async () => {
    const onChange = vi.fn();
    view = await mount(<Switch checked={false} onChange={onChange} disabled aria-label="启用通知" />);
    const control = switchOf(view.host);

    expect(control.disabled).toBe(true);
    await click(control);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("点标签文字同样切换", async () => {
    const onChange = vi.fn();
    view = await mount(<Switch checked={false} onChange={onChange} label="启用通知" />);
    const text = view.host.querySelector("label > span:last-child");
    if (!(text instanceof HTMLElement)) throw new Error("Missing label text");

    await click(text);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("Switch 标签位置", () => {
  it("默认 labelPlacement=end:开关在前、文字在后", async () => {
    view = await mount(<Switch checked={false} onChange={() => undefined} label="启用通知" />);
    const row = view.host.querySelector("label");
    if (!row) throw new Error("Missing label");

    expect(row.firstElementChild).toBe(switchOf(view.host));
    expect(row.lastElementChild?.textContent).toBe("启用通知");
  });

  it("labelPlacement=start:文字在前、开关在右,点文字照样切换", async () => {
    const onChange = vi.fn();
    view = await mount(<Switch checked={false} onChange={onChange} label="profile" labelPlacement="start" />);
    const row = view.host.querySelector("label");
    if (!row) throw new Error("Missing label");
    const control = switchOf(view.host);

    expect(row.firstElementChild?.textContent).toBe("profile");
    expect(row.lastElementChild).toBe(control);
    // 可及名称仍来自包裹它的 <label>,换位置不换语义。
    expect(control.closest("label")).toBe(row);

    await click(row.firstElementChild as HTMLElement);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("没有 label 时 labelPlacement 不起作用,只渲染开关本身", async () => {
    view = await mount(<Switch checked={false} onChange={() => undefined} labelPlacement="start" aria-label="启用通知" />);

    expect(view.host.querySelector("label")).toBeNull();
    expect(view.host.firstElementChild).toBe(switchOf(view.host));
  });
});

/** `help` 的浮层按需加载(React.lazy):挂载后等动态 import 落地再断言 ?。 */
async function mountHelp(node: Parameters<typeof mount>[0]): Promise<MountedView> {
  const mounted = await mount(node);
  await act(async () => {
    await import("./field-help");
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return mounted;
}

describe("Switch help", () => {
  it("? 在 <label> 外:点它只开说明,不切换开关;说明挂到开关的 aria-describedby", async () => {
    const onChange = vi.fn();
    view = await mountHelp(<Switch label="审批通知" help="状态变化时推送" checked={false} onChange={onChange} testId="notify" />);
    const button = byTestId(view.host, "notify-help");
    expect(view.host.querySelector("label")?.contains(button)).toBe(false);
    expect(button.getAttribute("aria-label")).toBe("说明：审批通知");

    const describedBy = switchOf(view.host).getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(describedBy)?.textContent).toBe("状态变化时推送");

    await act(async () => button.click());
    expect(document.querySelector("[data-test-id='notify-help-content']")?.hasAttribute("role")).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("descriptionId 指定说明节点 id;宿主 aria-describedby 排在其后;labels / locale 生效", async () => {
    view = await mountHelp(
      <Switch
        label="Notify"
        help="Pushes on change"
        descriptionId="notify-desc"
        aria-describedby="host-note"
        locale="en"
        labels={{ help: (label) => `Info ${label}` }}
        checked
        onChange={() => undefined}
        testId="n"
      />,
    );
    expect(switchOf(view.host).getAttribute("aria-describedby")).toBe("notify-desc host-note");
    expect(document.getElementById("notify-desc")?.textContent).toBe("Pushes on change");
    expect(byTestId(view.host, "n-help").getAttribute("aria-label")).toBe("Info Notify");
  });

  it("labelPlacement=start + help:顺序为「文字 ? 〔开关〕」,点文字切换,点 ? 不切换", async () => {
    const onChange = vi.fn();
    view = await mountHelp(<Switch label="审批通知" labelPlacement="start" help="状态变化时推送" checked={false} onChange={onChange} testId="notify" />);
    const row = view.host.querySelector("[data-part='switch']") as HTMLElement;
    const label = row.querySelector("label") as HTMLLabelElement;
    const help = byTestId(view.host, "notify-help");
    const control = switchOf(view.host);
    const order = [label, help, control];
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(label.textContent).toBe("审批通知");
    expect(label.htmlFor).toBe(control.id);
    expect(label.contains(help)).toBe(false);
    await act(async () => help.click());
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => label.click());
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("文字用 text-body token;没有 help 时不渲染 ?、不挂 aria-describedby", async () => {
    view = await mount(<Switch label="审批通知" checked={false} onChange={() => undefined} />);
    expect(view.host.querySelector("label")?.classList.contains("text-body")).toBe(true);
    expect(view.host.querySelector("button[aria-label]")).toBeNull();
    expect(switchOf(view.host).hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("Switch 状态文字(stateLabels)", () => {
  const STATE = { on: "开启", off: "关闭" };

  it("缺省不带状态文字", async () => {
    view = await mount(<Switch checked onChange={() => undefined} aria-label="启用" />);
    expect(view.host.querySelector("[data-part='switch-state']")).toBeNull();
    expect(view.host.firstElementChild).toBe(switchOf(view.host));
  });

  it("开关右侧跟状态文字,随 checked 在开启 / 关闭之间切换;文字对读屏隐藏,状态由 aria-checked 表达", async () => {
    view = await mount(<Switch checked={false} onChange={() => undefined} aria-label="启用" stateLabels={STATE} />);
    const text = () => view?.host.querySelector("[data-part='switch-state']") as HTMLElement;

    expect(text().textContent).toBe("关闭");
    expect(text().getAttribute("aria-hidden")).toBe("true");
    expect(switchOf(view.host).nextElementSibling).toBe(text());
    await view.rerender(<Switch checked onChange={() => undefined} aria-label="启用" stateLabels={STATE} />);
    expect(text().textContent).toBe("开启");
    expect(switchOf(view.host).getAttribute("aria-checked")).toBe("true");
  });

  it("没有 label 时点状态文字同样切换(包一层 <label>);禁用时不切换", async () => {
    const onChange = vi.fn();
    view = await mount(<Switch checked={false} onChange={onChange} aria-label="启用" stateLabels={STATE} />);
    await click(view.host.querySelector("[data-part='switch-state']") as HTMLElement);
    expect(onChange).toHaveBeenCalledWith(true);

    onChange.mockClear();
    await view.rerender(<Switch checked={false} disabled onChange={onChange} aria-label="启用" stateLabels={STATE} />);
    await click(view.host.querySelector("[data-part='switch-state']") as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("带 label 时状态文字在同一个 <label> 里,不另套一层;开关与状态文字作为一组", async () => {
    view = await mount(<Switch checked onChange={() => undefined} label="仅工作日" labelPlacement="start" stateLabels={STATE} />);
    const labels = view.host.querySelectorAll("label");
    expect(labels).toHaveLength(1);
    expect(labels[0]?.textContent).toBe("仅工作日开启");
    expect(labels[0]?.firstElementChild?.textContent).toBe("仅工作日");
    expect(labels[0]?.lastElementChild?.contains(switchOf(view.host))).toBe(true);
  });

  it("labelPlacement=start + help:状态文字同样可点(自带一层 <label>,不嵌在文字 <label> 里)", async () => {
    const onChange = vi.fn();
    view = await mountHelp(
      <Switch label="审批通知" labelPlacement="start" help="状态变化时推送" checked={false} onChange={onChange} stateLabels={STATE} testId="notify" />,
    );
    const state = view.host.querySelector("[data-part='switch-state']") as HTMLElement;
    const wrapper = state.closest("label") as HTMLLabelElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper.contains(switchOf(view.host))).toBe(true);
    expect(wrapper.querySelector("label")).toBeNull();
    await click(state);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("禁用时透明度只落一次:轨道自带 disabled:opacity-50,文字 / 状态字各淡化一次,包着开关的层不再叠透明度", async () => {
    const cases = [
      <Switch key="a" checked={false} disabled onChange={() => undefined} aria-label="启用" stateLabels={STATE} />,
      <Switch key="b" checked={false} disabled onChange={() => undefined} label="仅工作日" stateLabels={STATE} />,
      <Switch key="c" checked={false} disabled onChange={() => undefined} label="仅工作日" labelPlacement="start" help="说明" stateLabels={STATE} />,
    ];
    for (const element of cases) {
      view = await mountHelp(element);
      const control = switchOf(view.host);
      for (let node = control.parentElement; node && node !== view.host; node = node.parentElement) {
        expect(node.className, node.outerHTML.slice(0, 80)).not.toMatch(/(^|\s)opacity-/);
      }
      expect((view.host.querySelector("[data-part='switch-state']") as HTMLElement).className).toContain("opacity-50");
      await view.unmount();
      view = null;
    }
  });

  it("开关在栅格控件槽里不被拉伸(justify-self-start)", async () => {
    view = await mount(<Switch checked onChange={() => undefined} aria-label="启用" stateLabels={STATE} />);
    expect(view.host.firstElementChild?.className).toContain("justify-self-start");
    await view.rerender(<Switch checked onChange={() => undefined} aria-label="启用" />);
    expect(switchOf(view.host).className).toContain("justify-self-start");
  });
});
