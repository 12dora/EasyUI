// @vitest-environment happy-dom
/**
 * User risk: 标签 / 提示 / 错误是录入界面里被反复扫读的文本。`uppercase` + `tracking`
 * 对中文毫无"大写"效果,只是把字距拉散;ink-faint 在浅底上也只擦着 AA 的下限。这里把口径钉死,
 * 免得以后有人"顺手"把字号压回去。
 *
 * 另一条:纵向间距必须走 `--ui-gap-*` / `--ui-field-gap`。谁把它写回 `gap-1` / `gap-4`
 * 这类固定值,「设置 → 外观 → 行距」就对那一处失效 —— 用户调了松紧,那块表单纹丝不动。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, FieldLabel, Input } from "./field";
import { FormGrid } from "./form-grid";
import { FormLayout } from "./form-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("FieldLabel 排版", () => {
  it("13px 标签档(text-label)、不做 uppercase / tracking(对 CJK 无意义)", async () => {
    view = await mount(<FieldLabel>名称</FieldLabel>);
    const label = view.host.firstElementChild as HTMLElement;

    expect(label.className).toContain("text-label");
    expect(label.className).toContain("text-ink-soft");
    expect(label.className).not.toContain("text-caption");
    expect(label.className).not.toContain("uppercase");
    expect(label.className).not.toContain("tracking-");
  });

  it("必填星号在标签文字之前,颜色 signal-ink(AA),间隔 4px,对读屏隐藏", async () => {
    view = await mount(<FieldLabel required>名称</FieldLabel>);
    const label = view.host.firstElementChild as HTMLElement;
    const mark = label.querySelector("[data-part='required-mark']") as HTMLElement;

    expect(label.firstElementChild).toBe(mark);
    expect(label.textContent).toBe("*名称");
    expect(mark.className).toContain("text-[rgb(var(--signal-ink))]");
    expect(mark.className).toContain("me-1");
    expect(mark.className).not.toContain("ml-1");
    expect(mark.getAttribute("aria-hidden")).toBe("true");
  });

  it("不必填没有星号", async () => {
    view = await mount(<FieldLabel>名称</FieldLabel>);
    expect(view.host.querySelector("[data-part='required-mark']")).toBeNull();
  });
});

describe("Field 提示与错误", () => {
  it("提示 12px + ink-soft(7.58:1),不再用 11px 的 ink-faint", async () => {
    view = await mount(
      <Field label="名称" hint="用于对外展示">
        <Input />
      </Field>,
    );
    const hint = view.host.querySelector("[id$='-hint']") as HTMLElement;

    expect(hint.textContent).toBe("用于对外展示");
    expect(hint.className).toContain("text-caption");
    expect(hint.className).toContain("text-ink-soft");
    expect(hint.className).not.toContain("text-ink-faint");
  });

  it("错误 12px + signal-ink(6.47:1),不再用 --signal 直出", async () => {
    view = await mount(
      <Field label="名称" error="名称不能为空">
        <Input />
      </Field>,
    );
    const error = view.host.querySelector("[id$='-error']") as HTMLElement;

    expect(error.textContent).toBe("名称不能为空");
    expect(error.className).toContain("text-caption");
    expect(error.className).toContain("text-[rgb(var(--signal-ink))]");
  });

  it("排版改动没有动 label / 描述的无障碍关联", async () => {
    view = await mount(
      <Field label="名称" hint="用于对外展示" required>
        <Input />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    const label = view.host.querySelector("label") as HTMLLabelElement;
    const hint = view.host.querySelector("[id$='-hint']") as HTMLElement;

    expect(label.getAttribute("for")).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(hint.id);
    expect(input.getAttribute("aria-required")).toBe("true");
  });
});

describe("Field description(说明句)", () => {
  it("控件下方一行说明:text-caption ink-soft,挂进 aria-describedby,hint 不受影响", async () => {
    view = await mount(
      <Field label="发票金额" description="按整张发票填写；填 0 清除" hint="单位：元" testId="amount">
        <Input />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    const description = view.host.querySelector("[data-part='field-description']") as HTMLElement;
    expect(description.textContent).toBe("按整张发票填写；填 0 清除");
    expect(description.className).toContain("text-caption");
    expect(description.className).toContain("text-ink-soft");
    const ids = input.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids).toEqual([`${input.id}-hint`, `${input.id}-description`]);
    expect(ids.at(-1)).toBe(description.id);
  });

  it("有错误时错误行在前、说明仍显示;hint 让位给错误,描述顺序为 error → description", async () => {
    view = await mount(
      <Field label="发票金额" description="按整张发票填写" hint="单位：元" error="金额须大于 0">
        <Input />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    const error = view.host.querySelector(`#${CSS.escape(`${input.id}-error`)}`) as HTMLElement;
    const description = view.host.querySelector("[data-part='field-description']") as HTMLElement;
    expect(view.host.textContent).not.toContain("单位：元");
    expect(error.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(input.getAttribute("aria-describedby")).toBe(`${error.id} ${description.id}`);
  });

  it.each(["top", "start", "hidden"] as const)("标签位置 %s 都渲染说明并连到控件", async (labelPlacement) => {
    view = await mount(
      <Field label="备注" labelPlacement={labelPlacement} description="一句话说明">
        <Input />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    const description = view.host.querySelector("[data-part='field-description']") as HTMLElement;
    expect(description.textContent).toBe("一句话说明");
    expect(input.getAttribute("aria-describedby")).toBe(description.id);
  });

  it("FormGrid 同一行字段顶对齐:栅格项为纵向 flex,说明折行只撑高这一行,不错位下一行", async () => {
    view = await mount(
      <FormGrid>
        <Field label="甲" description="很长的一句说明很长的一句说明很长的一句说明很长的一句说明">
          <Input />
        </Field>
        <Field label="乙" hint="单位：元">
          <Input />
        </Field>
      </FormGrid>,
    );
    const fields = view.host.querySelectorAll<HTMLElement>("[data-part='field']");
    for (const field of fields) expect(field.className).toContain("flex-col");
    expect(view.host.querySelector("[data-part='form-grid-body']")?.className).not.toContain("items-center");
  });
});

describe("行距变量", () => {
  it("Field 的标签→控件间距走 --ui-field-gap(缺省 8px),不写死", async () => {
    view = await mount(
      <Field label="名称">
        <Input />
      </Field>,
    );
    const wrapper = view.host.firstElementChild as HTMLElement;

    expect(wrapper.className).toContain("gap-[var(--ui-field-gap,8px)]");
    expect(wrapper.className).not.toMatch(/\bgap-1\b/);
  });

  it("提示贴控件 4px:消息槽用负外边距抵掉 --ui-field-gap 多出的部分", async () => {
    view = await mount(
      <Field label="名称" hint="单位:kg">
        <Input />
      </Field>,
    );
    const slot = view.host.querySelector("[data-part='field-messages']") as HTMLElement;
    expect(slot.className).toContain("-mt-[calc(var(--ui-field-gap,8px)_-_4px)]");
    expect(slot.className).not.toContain("min-h-");
  });
});

describe("Field 标签位置", () => {
  it("默认 top:结构与类名保持原样", async () => {
    view = await mount(
      <Field label="名称" hint="用于对外展示" className="extra">
        <Input />
      </Field>,
    );
    const wrapper = view.host.firstElementChild as HTMLElement;

    // 栅格外另带纵向节奏类(在 `<form>` 里紧跟另一个字段时留栅格行距)。
    expect(wrapper.className).toBe("flex min-w-0 flex-col gap-[var(--ui-field-gap,8px)] extra [form:not(.ant-form-inline)>[data-part=field]+&]:mt-[var(--ui-gap-md,16px)]");
    // top 与 start 共用 data-part="field";top 不带 data-label-placement。
    expect(wrapper.getAttribute("data-part")).toBe("field");
    expect(wrapper.hasAttribute("data-label-placement")).toBe(false);
    // 标签行 / 控件槽 / 消息槽
    expect(wrapper.children).toHaveLength(3);
    expect((wrapper.children[0] as HTMLElement).className).toBe("flex h-6 min-w-0 items-center gap-1");
    expect((wrapper.children[1] as HTMLElement).getAttribute("data-part")).toBe("field-control");
    expect(wrapper.children[1].firstElementChild?.tagName).toBe("INPUT");
    expect((wrapper.children[2] as HTMLElement).getAttribute("data-part")).toBe("field-messages");
    expect((wrapper.children[2].firstElementChild as HTMLElement).className).toBe("text-caption text-ink-soft");
  });

  it("控件槽:最小高 = 控件尺寸,内容垂直居中、横向铺满;矮控件(开关 / 勾选)与输入框同一条中线", async () => {
    view = await mount(
      <>
        <Field label="名称" testId="md"><Input /></Field>
        <Field label="小" size="sm" testId="sm"><Input /></Field>
        <Field label="大" size="lg" testId="lg"><Input /></Field>
      </>,
    );
    const slot = (id: string) => byTestId(view!.host, id).querySelector("[data-part='field-control']") as HTMLElement;
    for (const id of ["md", "sm", "lg"]) {
      expect(slot(id).className).toContain("items-center");
      expect(slot(id).className).toContain("grid-cols-[minmax(0,1fr)]");
    }
    expect(slot("md").className).toContain("min-h-8");
    expect(slot("sm").className).toContain("min-h-6");
    expect(slot("lg").className).toContain("min-h-10");
  });

  it("没有消息时不渲染消息槽(栅格外),也不多占一段间距", async () => {
    view = await mount(<Field label="名称"><Input /></Field>);
    expect(view.host.querySelector("[data-part='field-messages']")).toBeNull();
  });

  it("栅格里:没有消息的字段不渲染消息槽(不预留空行);报错的字段只在自己的槽里留至少一行(18px)", async () => {
    view = await mount(
      <FormGrid>
        <Field label="甲" testId="plain"><Input /></Field>
        <Field label="乙" error="必填" testId="bad"><Input /></Field>
      </FormGrid>,
    );
    const slotOf = (id: string) => byTestId(view!.host, id).querySelector("[data-part='field-messages']") as HTMLElement | null;
    expect(slotOf("plain")).toBeNull();
    expect(slotOf("bad")?.className).toContain("min-h-[1.125rem]");
    expect(slotOf("bad")?.className).not.toContain("-mb-2.5");
    expect(slotOf("bad")?.textContent).toBe("必填");
    expect(slotOf("bad")?.querySelector("[data-part='field-error']")?.textContent).toBe("必填");
  });
});

describe("Field 标签位置:start", () => {
  it("start:标签列走 --easy-form-label-width,标签与控件首行对齐,提示在控件列下", async () => {
    view = await mount(
      <Field label="名称" hint="用于对外展示" labelPlacement="start">
        <Input />
      </Field>,
    );
    const wrapper = view.host.firstElementChild as HTMLElement;
    const labelBox = wrapper.querySelector("[data-part='field-label']") as HTMLElement;
    const controlBox = wrapper.querySelector("[data-part='field-control']") as HTMLElement;
    const hint = wrapper.querySelector("[id$='-hint']") as HTMLElement;

    expect(wrapper.getAttribute("data-label-placement")).toBe("start");
    expect(wrapper.className).toContain("grid-cols-[minmax(0,var(--easy-form-label-width,8rem))_minmax(0,1fr)]");
    expect(wrapper.className).toMatch(/(^|\s)w-full(\s|$)/);
    // 字段自身太窄(或工作区是手机宽度)时三个子节点各占整行 = 标签在上;够宽才并排(field-cols)。
    expect(wrapper.className).toContain("easy-field-start");
    expect(labelBox.className).toContain("col-span-2 field-cols:col-span-1");
    expect(labelBox.className).toContain("field-cols:min-h-8");
    // 水平标签右对齐,单行截断。
    expect(labelBox.className).toContain("field-cols:justify-end");
    expect(labelBox.querySelector("label")?.className).toContain("truncate");
    expect(controlBox.className).toContain("min-h-8");
    expect(controlBox.className).toContain("field-cols:col-start-2");
    expect(controlBox.querySelector("input")).not.toBeNull();
    // 提示在控件列下的消息槽里(与 top 版式同一个槽);栅格外不预留高度。
    const slot = hint.parentElement as HTMLElement;
    expect(slot.getAttribute("data-part")).toBe("field-messages");
    expect(slot.className).toContain("field-cols:col-start-2");
    expect(slot.parentElement).toBe(wrapper);
    expect(slot.className).not.toContain("min-h-[1.125rem]");
  });

  it("start 在栅格里同样只给报错的字段渲染消息槽,其余字段不留空行", async () => {
    view = await mount(
      <FormGrid>
        <Field label="甲" labelPlacement="start" testId="plain"><Input /></Field>
        <Field label="乙" labelPlacement="start" error="必填" testId="bad"><Input /></Field>
      </FormGrid>,
    );
    const slotOf = (id: string) => byTestId(view!.host, id).querySelector("[data-part='field-messages']") as HTMLElement | null;
    expect(slotOf("plain")).toBeNull();
    expect(slotOf("bad")?.className).toContain("min-h-[1.125rem]");
    expect(slotOf("bad")?.className).toContain("field-cols:col-start-2");
    expect(slotOf("bad")?.textContent).toBe("必填");
  });

  it("标签的截断层带标签字号与颜色(省略号与文字同号同色)", async () => {
    view = await mount(
      <>
        <Field label="名称" testId="top"><Input /></Field>
        <Field label="名称" labelPlacement="start" testId="start"><Input /></Field>
      </>,
    );
    for (const id of ["top", "start"]) {
      const label = byTestId(view.host, id).querySelector("[data-part='field-label'] label") as HTMLElement;
      expect(label.className.split(" "), id).toEqual(expect.arrayContaining(["truncate", "text-label", "text-ink-soft"]));
    }
  });

  it("start 下无障碍关联不变", async () => {
    view = await mount(
      <Field label="名称" error="名称不能为空" required labelPlacement="start">
        <Input />
      </Field>,
    );
    const input = view.host.querySelector("input") as HTMLInputElement;
    const label = view.host.querySelector("label") as HTMLLabelElement;
    const error = view.host.querySelector("[id$='-error']") as HTMLElement;

    expect(label.getAttribute("for")).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(error.id);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
  });

  it("FormLayout 提供默认位置,Field 自身 prop 优先", async () => {
    view = await mount(
      <FormLayout labelPlacement="start">
        <Field label="继承"><Input data-test-id="inherit" /></Field>
        <Field label="覆盖" labelPlacement="top"><Input data-test-id="override" /></Field>
      </FormLayout>,
    );
    const inherit = byTestId(view.host, "inherit").closest("[data-part='field']");
    const override = byTestId(view.host, "override").closest("[data-part='field']") as HTMLElement;

    expect(inherit?.getAttribute("data-label-placement")).toBe("start");
    expect(override.className).toContain("flex min-w-0 flex-col gap-[var(--ui-field-gap,8px)]");
    expect(override.getAttribute("data-part")).toBe("field");
    expect(override.hasAttribute("data-label-placement")).toBe(false);
  });

  it("无标签时不渲染标签块,长标签不撑破控件列", async () => {
    const longLabel = "这是一个非常长的字段标签用于验证截断与换行行为";
    view = await mount(
      <>
        <Field labelPlacement="start"><Input data-test-id="bare" /></Field>
        <Field label={longLabel} labelPlacement="start"><Input /></Field>
      </>,
    );
    const bare = byTestId(view.host, "bare").closest("[data-part='field']") as HTMLElement;
    expect(bare.querySelector("[data-part='field-label']")).toBeNull();
    const labels = view.host.querySelectorAll("[data-part='field-label']");
    expect(labels).toHaveLength(1);
    expect(labels[0].className).toContain("min-w-0");
    expect(labels[0].textContent).toContain(longLabel);
  });
});

describe("Field locale", () => {
  it("locale 决定 ? 按钮的读屏名,优先于缺省中文", async () => {
    view = await mount(
      <Field label="Qty" help="Units per pack" locale="en" testId="f">
        <Input />
      </Field>,
    );
    expect(byTestId(view.host, "f-help").getAttribute("aria-label")).toBe("About Qty");
  });

  it("不给 locale 时用缺省中文", async () => {
    view = await mount(
      <Field label="数量" help="每箱件数" testId="f">
        <Input />
      </Field>,
    );
    expect(byTestId(view.host, "f-help").getAttribute("aria-label")).toBe("说明：数量");
  });
});
