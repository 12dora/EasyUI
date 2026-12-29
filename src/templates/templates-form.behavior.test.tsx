// @vitest-environment happy-dom
/**
 * 用户风险(FormPageTemplate,0.70):表单页整页限宽居中、右半屏空白;或页头满宽而白底吸底提交栏停在半屏处(「按钮右边被截掉」);
 * 换档时表单重挂载丢输入。jsdom 不排版,这里钉住结构与类名;真实几何由陈列站 `page-width` 巡检负责。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FormPageTemplate } from "./form-page-template";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  return view;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

function hasPart(host: ParentNode, part: string): boolean {
  return host.querySelector(`[data-part='${part}']`) !== null;
}

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

/** 按文档顺序列出模板区域(只取 template-* 区域)。 */
function regionOrder(root: Element): string[] {
  return Array.from(root.querySelectorAll("[data-part^='template-']")).map((node) => node.getAttribute("data-part") ?? "");
}

describe("FormPageTemplate", () => {
  it("默认(0.70)占满工作区:页头 → 表单栏(提示 → 表单)→ 提交栏,不限宽、不居中、不标窄档", async () => {
    const { host } = await render(
      <FormPageTemplate testId="form" header="新建客户" notice="已恢复草稿" footer={<button type="submit">保存</button>}>
        <fieldset />
      </FormPageTemplate>,
    );
    const root = byTestId(host, "form");
    expect(root.getAttribute("data-template")).toBe("form");
    expect(classesOf(root)).toContain("w-full");
    for (const node of [root, partOf(host, "template-form-column")]) {
      expect(classesOf(node).some((name) => name.includes("max-w-") || name === "mx-auto")).toBe(false);
    }
    expect(root.hasAttribute("data-page-width")).toBe(false);
    expect(regionOrder(root)).toEqual(["template-header", "template-form-column", "template-notice", "template-body", "template-footer"]);
  });

  it("提交栏是模板根的直接区域(与页头同宽),包裹层不生成盒子,吸底由 FormFooter 自己决定", async () => {
    const { host } = await render(
      <FormPageTemplate testId="form" header="新建客户" footer={<button type="submit">保存</button>}>
        <fieldset />
      </FormPageTemplate>,
    );
    const footer = partOf(host, "template-footer");
    expect(classesOf(footer)).toContain("contents");
    expect(footer.parentElement).toBe(byTestId(host, "form"));
    expect(hasPart(host, "template-notice")).toBe(false);
  });

  it.each([
    ["sm", "max-w-[36rem]"],
    ["md", "max-w-[48rem]"],
    ["lg", "max-w-[60rem]"],
  ] as const)("width=%s(constrain=page)→ 整页 %s 居中,标 data-page-width=narrow", async (width, expected) => {
    const { host } = await render(
      <FormPageTemplate testId="form" header="新建" footer="提交" width={width}>
        <fieldset />
      </FormPageTemplate>,
    );
    const root = byTestId(host, "form");
    expect(classesOf(root)).toEqual(expect.arrayContaining(["mx-auto", "w-full", expected]));
    expect(root.getAttribute("data-page-width")).toBe("narrow");
    expect(root.hasAttribute("data-width-reason")).toBe(false);
  });

  it("narrowReason 只在窄档落成 data-width-reason(去首尾空白);full 档忽略", async () => {
    const { host, rerender } = await render(
      <FormPageTemplate testId="form" header="改密" footer="提交" width="sm" narrowReason=" 单列短表单 ">
        <fieldset />
      </FormPageTemplate>,
    );
    expect(byTestId(host, "form").getAttribute("data-width-reason")).toBe("单列短表单");
    await rerender(
      <FormPageTemplate testId="form" header="改密" footer="提交" narrowReason="单列短表单">
        <fieldset />
      </FormPageTemplate>,
    );
    expect(byTestId(host, "form").hasAttribute("data-width-reason")).toBe(false);
  });

  it("constrain=body:根、页头、提交栏满宽,表单栏(提示 → 表单)限宽靠左;提交栏按钮行收到表单栏宽", async () => {
    const { host } = await render(
      <FormPageTemplate testId="form" header="编辑" notice="已恢复草稿" footer={<button type="submit">保存</button>} width="lg" constrain="body">
        <fieldset />
      </FormPageTemplate>,
    );
    const root = byTestId(host, "form");
    expect(classesOf(root)).toContain("w-full");
    expect(classesOf(root).some((name) => name.includes("max-w-") || name === "mx-auto")).toBe(false);
    expect(root.getAttribute("data-page-width")).toBe("narrow");
    expect(root.style.getPropertyValue("--easy-form-col")).toBe("60rem");
    const column = partOf(host, "template-form-column");
    expect(column.parentElement).toBe(root);
    expect(classesOf(column)).toEqual(expect.arrayContaining(["flex", "flex-col", "w-full", "max-w-[60rem]"]));
    expect(classesOf(column)).not.toContain("mx-auto");
    expect(partOf(host, "template-header").parentElement).toBe(root);
    const footer = partOf(host, "template-footer");
    expect(footer.parentElement).toBe(root);
    expect(classesOf(footer)).toContain("[&>[data-part=form-footer]>[data-part=action-row]]:max-w-(--easy-form-col)");
    expect(regionOrder(root)).toEqual(["template-header", "template-form-column", "template-notice", "template-body", "template-footer"]);
  });

  it("换档不重挂载表单(结构不变)", async () => {
    const { host, rerender } = await render(
      <FormPageTemplate header="编辑" footer="提交">
        <input data-test-id="probe" />
      </FormPageTemplate>,
    );
    const probe = byTestId(host, "probe") as HTMLInputElement;
    probe.value = "草稿";
    await rerender(
      <FormPageTemplate header="编辑" footer="提交" width="md" constrain="body">
        <input data-test-id="probe" />
      </FormPageTemplate>,
    );
    expect(byTestId(host, "probe")).toBe(probe);
    expect(probe.value).toBe("草稿");
  });
});
