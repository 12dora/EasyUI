// @vitest-environment happy-dom
/**
 * User risk: 字段解释写成控件下方的一行字,多占一行、同一行的字段高低不齐。`help` 把解释收进标签后的 ?:
 * 这里钉住 ? 的位置(top / start 两种标签布局)、hover / focus / 触屏点按 / Escape 行为、
 * 读屏关联(按钮名「说明：<标签>」+ 控件 aria-describedby 带上说明正文),以及多列栅格里提示 / 错误不挪动邻居控件。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { UiLocaleProvider } from "../ui-locale";
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "./dialog";
import { Field, Input } from "./field";
import { FIELD_LABEL_CATALOG } from "./field-labels";
import { FormGrid } from "./form-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function tooltip(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-test-id='qty-help-content']");
}

async function renderHelp(labelPlacement: "top" | "start" = "top") {
  view = await mount(
    <Field label="数量" help="按库存单位填写,含赠品" testId="qty" labelPlacement={labelPlacement}>
      <Input />
    </Field>,
  );
  const button = byTestId(view.host, "qty-help") as HTMLButtonElement;
  const input = view.host.querySelector("input") as HTMLInputElement;
  return { host: view.host, button, input };
}

function pointer(type: string, pointerType: string): PointerEvent {
  return new PointerEvent(type, { bubbles: true, pointerType });
}

describe("Field help:位置与结构", () => {
  it("top:? 紧跟标签,在标签行里;不在控件下方多出一行", async () => {
    const { host, button } = await renderHelp();
    const labelRow = host.querySelector("label")?.parentElement as HTMLElement;

    expect(labelRow.contains(button)).toBe(true);
    expect(button.querySelector("svg[data-icon='help']")).not.toBeNull();
    expect(button.className).toContain("-m-1.25");
    expect(host.querySelector("[id$='-hint']")).toBeNull();
  });

  it("start:? 在标签带里,不在控件列", async () => {
    const { host, button } = await renderHelp("start");
    const labelBand = host.querySelector("[data-part='field-label']") as HTMLElement;
    const controlCol = host.querySelector("[data-part='field-control']") as HTMLElement;

    expect(labelBand.contains(button)).toBe(true);
    expect(controlCol.contains(button)).toBe(false);
  });

  it("栅格里的标签带:? 与 info 同在 24px 标签行里,info 排在 ? 之后", async () => {
    view = await mount(
      <FormGrid>
        <Field label="数量" help="说明" info={<span data-test-id="custom-info">i</span>} testId="qty">
          <Input />
        </Field>
      </FormGrid>,
    );
    const row = view.host.querySelector("[data-part='field-label']") as HTMLElement;
    const help = byTestId(view.host, "qty-help");
    const info = byTestId(view.host, "custom-info");

    expect(row.className).toContain("h-6");
    expect(row.contains(help) && row.contains(info)).toBe(true);
    expect(help.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("没有 label 时不渲染 ?,控件也不挂悬空的 describedby", async () => {
    view = await mount(
      <Field help="说明" testId="qty">
        <Input />
      </Field>,
    );
    expect(view.host.querySelector("[data-test-id='qty-help']")).toBeNull();
    expect(view.host.querySelector("input")?.getAttribute("aria-describedby")).toBeNull();
  });
});

describe("Field help:无障碍", () => {
  it("按钮读屏名为「说明：<标签>」(文案目录),不与控件同名;en 下为 About <label>,labels 可覆盖", async () => {
    const { button } = await renderHelp();
    expect(button.getAttribute("aria-label")).toBe(FIELD_LABEL_CATALOG["zh-CN"].help("数量"));
    expect(button.getAttribute("aria-label")).toBe("说明：数量");
    expect(button.getAttribute("aria-label")).not.toBe("数量");
    await view?.unmount();

    view = await mount(
      <UiLocaleProvider locale="en">
        <Field label="Qty" help="Stock unit" testId="en">
          <Input />
        </Field>
        <Field label="Qty" help="Stock unit" testId="custom" labels={{ help: (label) => `${label} guidance` }}>
          <Input />
        </Field>
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "en-help").getAttribute("aria-label")).toBe("About Qty");
    expect(byTestId(view.host, "custom-help").getAttribute("aria-label")).toBe("Qty guidance");
  });

  it("ReactNode 标签取纯文本作读屏名(必填星号不计入);取不到文本时用通用名「说明」", async () => {
    view = await mount(
      <>
        <Field label={<span>到货 <b>日期</b></span>} help="说明" required testId="rich">
          <Input />
        </Field>
        <Field label={<svg aria-hidden="true" />} help="说明" testId="icon">
          <Input />
        </Field>
      </>,
    );
    expect(byTestId(view.host, "rich-help").getAttribute("aria-label")).toBe("说明：到货 日期");
    expect(byTestId(view.host, "icon-help").getAttribute("aria-label")).toBe("说明");
  });

  it("说明正文常驻(hidden)并挂到控件与按钮的 aria-describedby,排在提示 / 错误之前", async () => {
    view = await mount(
      <Field label="数量" help="按库存单位填写" hint="单位:kg" testId="qty">
        <Input />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    const button = byTestId(view.host, "qty-help");
    const [helpId, hintId] = (input.getAttribute("aria-describedby") ?? "").split(" ");
    const helpNode = document.getElementById(helpId ?? "") as HTMLElement;

    expect(helpNode.textContent).toBe("按库存单位填写");
    expect(helpNode.hidden).toBe(true);
    expect(document.getElementById(hintId ?? "")?.textContent).toBe("单位:kg");
    expect(button.getAttribute("aria-describedby")).toBe(helpId);
  });
});

describe("Field help:开合行为", () => {
  it("focus 打开、Escape 关闭,浮层不是 tooltip(披露模式)且 portal 到 body", async () => {
    const { host, button } = await renderHelp();
    expect(tooltip()).toBeNull();

    await act(async () => button.focus());
    const tip = tooltip();
    expect(tip?.hasAttribute("role")).toBe(false);
    expect(button.getAttribute("aria-describedby")).not.toBe(tip?.id);
    expect(tip?.textContent).toBe("按库存单位填写,含赠品");
    expect(host.contains(tip)).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe(tip?.id);

    await act(async () => {
      button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(tooltip()).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("鼠标 hover 打开;键盘 / 鼠标点击只会打开,不会把已开的关掉", async () => {
    const { button } = await renderHelp();
    const wrapper = button.parentElement as HTMLElement;

    await act(async () => {
      wrapper.dispatchEvent(pointer("pointerover", "mouse"));
      wrapper.dispatchEvent(pointer("pointerenter", "mouse"));
    });
    expect(tooltip()).not.toBeNull();

    await act(async () => button.click());
    expect(tooltip()).not.toBeNull();
  });

  it("触屏:点按切换开合(focus 不抢先打开)", async () => {
    const { button } = await renderHelp();
    const tap = async () => {
      await act(async () => {
        button.dispatchEvent(pointer("pointerdown", "touch"));
        button.focus();
        button.click();
      });
    };

    await tap();
    expect(tooltip()).not.toBeNull();
    await tap();
    expect(tooltip()).toBeNull();
  });

  it("触屏按下被取消(pointercancel,没有 click)后,键盘 focus 仍能打开", async () => {
    const { button } = await renderHelp();
    await act(async () => {
      button.dispatchEvent(pointer("pointerdown", "touch"));
      button.dispatchEvent(pointer("pointercancel", "touch"));
    });
    await act(async () => button.focus());
    expect(tooltip()).not.toBeNull();
  });

  it("触屏按下后失焦(没有 click)也清掉触屏标记:再次键盘 focus 能打开", async () => {
    const { button } = await renderHelp();
    await act(async () => {
      button.dispatchEvent(pointer("pointerdown", "touch"));
      button.focus();
    });
    expect(tooltip()).toBeNull();
    await act(async () => button.blur());
    await act(async () => button.focus());
    expect(tooltip()).not.toBeNull();
  });

  it("点外面关闭", async () => {
    const { button } = await renderHelp();
    await act(async () => button.click());
    expect(tooltip()).not.toBeNull();

    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(tooltip()).toBeNull();
  });

  it("Dialog 里 hover 打开、焦点在输入框:第一次 Escape 只关浮层,不连带关对话框;再按才关对话框", async () => {
    let closed = 0;
    view = await mount(
      <Dialog open title="编辑" onClose={() => (closed += 1)} motion="none">
        <Field label="数量" help="按库存单位填写,含赠品" testId="qty">
          <Input />
        </Field>
      </Dialog>,
    );
    const button = byTestId(document.body, "qty-help") as HTMLButtonElement;
    const input = document.body.querySelector("[role='dialog'] input") as HTMLInputElement;
    await act(async () => input.focus());
    await act(async () => {
      button.parentElement?.dispatchEvent(pointer("pointerover", "mouse"));
      button.parentElement?.dispatchEvent(pointer("pointerenter", "mouse"));
    });
    expect(tooltip()).not.toBeNull();

    const esc = () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await act(async () => {
      esc();
    });
    expect(tooltip()).toBeNull();
    expect(closed).toBe(0);

    await act(async () => {
      esc();
    });
    expect(closed).toBe(1);
  });
});

describe("FormGrid 同行对齐", () => {
  it("同一行有的带提示 / 错误、有的没有:控件槽都是第 2 个子节点,标签带同为固定 24px,消息在控件槽之后", async () => {
    view = await mount(
      <FormGrid>
        <Field label="名称" testId="a">
          <Input />
        </Field>
        <Field label="数量" hint="单位:kg" testId="b">
          <Input />
        </Field>
        <Field label="日期" error="必填" help="说明" testId="c">
          <Input />
        </Field>
      </FormGrid>,
    );
    for (const id of ["a", "b", "c"]) {
      const field = byTestId(view.host, id);
      const [band, control] = Array.from(field.children) as HTMLElement[];
      expect(band?.className).toContain("h-6");
      expect(control?.getAttribute("data-part")).toBe("field-control");
      expect(control?.firstElementChild?.tagName).toBe("INPUT");
      expect(field.className).toContain("flex-col");
      expect(field.className).not.toMatch(/\bjustify-(end|between|center)\b/);
    }
    const grid = view.host.querySelector("[data-part='form-grid-body']") as HTMLElement;
    expect(grid.className).not.toMatch(/\bitems-(end|center|baseline)\b/);
  });
});
