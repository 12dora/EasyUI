// @vitest-environment happy-dom
/**
 * User risk: FormLayout 是表单页的骨架 —— 字段要与 FormGrid 落在同一套等宽列上,标签列宽靠 `--easy-form-label-width`
 * 一处下发,吸底操作条不能被当成栅格格子。FormSection 的外观见 form-section.behavior.test.tsx。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { CompactAppFrame } from "../compact";
import { Card } from "./card";
import { FormLayout } from "./form-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const layoutBody = (host: HTMLElement, id: string) =>
  byTestId(host, id).querySelector<HTMLElement>("[data-part='form-layout-body']") as HTMLElement;

describe("FormLayout", () => {
  it("缺省:表单列栅格、md 间距、标签列宽 8rem、标签在上;没有列数", async () => {
    view = await mount(
      <FormLayout testId="form">
        <Field label="名称"><Input /></Field>
      </FormLayout>,
    );
    const root = byTestId(view.host, "form");

    expect(root.getAttribute("data-part")).toBe("form-layout");
    const body = layoutBody(view.host, "form");
    expect(root.className.split(" ")).toContain("easy-workspace");
    expect(root.hasAttribute("data-form-grid")).toBe(true);
    expect(root.hasAttribute("data-columns")).toBe(false);
    expect(body.parentElement).toBe(root);
    expect(body.className).toContain("@min-[30rem]/workspace:grid-cols-[repeat(auto-fill,minmax(var(--form-col),1fr))]");
    expect(root.style.getPropertyValue("--form-gap")).toBe("var(--ui-gap-md,4px)");
    expect(root.style.getPropertyValue("--easy-form-label-width")).toBe("8rem");
    expect(root.getAttribute("data-label-placement")).toBe("top");
    expect(root.querySelector("[data-label-placement='start']")).toBeNull();
  });

  it("标签列宽三档 6 / 8 / 10rem;gap 档写进 --form-gap", async () => {
    view = await mount(
      <>
        <FormLayout labelWidth="sm" gap="lg" testId="sm"><span /></FormLayout>
        <FormLayout labelWidth="lg" testId="lg"><span /></FormLayout>
      </>,
    );
    const sm = byTestId(view.host, "sm");
    expect(sm.style.getPropertyValue("--form-gap")).toBe("var(--ui-gap-lg,8px)");
    expect(sm.style.getPropertyValue("--easy-form-label-width")).toBe("6rem");
    expect(byTestId(view.host, "lg").style.getPropertyValue("--easy-form-label-width")).toBe("10rem");
  });

  it("start 布局下 Field 是两列网格容器,子节点窄了各占整行(标签在上),字段够宽才左右排(field-cols)", async () => {
    view = await mount(
      <FormLayout labelPlacement="start">
        <Field label="名称"><Input /></Field>
      </FormLayout>,
    );
    const field = view.host.querySelector("[data-part='field']") as HTMLElement;

    const tokens = field.className.split(/\s+/);
    expect(tokens).toEqual(expect.arrayContaining(["easy-field-start", "grid", "w-full"]));
    expect(tokens).not.toContain("flex-col");
    for (const part of ["field-label", "field-control"]) {
      const cell = field.querySelector(`[data-part='${part}']`) as HTMLElement;
      expect(cell.className, part).toMatch(/(^|\s)col-span-2(\s|$)/);
      expect(cell.className, part).toContain("field-cols:col-span-1");
    }
  });
});

describe("FormLayout footer 插槽", () => {
  const actions = (
    <>
      <button type="button">取消</button>
      <button type="button">保存</button>
    </>
  );

  it("缺省渲染吸底 FormFooter:在栅格之后、仍在工作区根节点内,testId 派生", async () => {
    view = await mount(
      <FormLayout testId="form" footer={actions}>
        <Field label="名称"><Input /></Field>
      </FormLayout>,
    );
    const root = byTestId(view.host, "form");
    const footer = byTestId(view.host, "form-footer");
    expect(footer.getAttribute("data-part")).toBe("form-footer");
    expect(footer.parentElement).toBe(root);
    expect(footer.previousElementSibling).toBe(layoutBody(view.host, "form"));
    expect(footer.getAttribute("data-sticky")).toBe("true");
    expect(footer.getAttribute("data-placement")).toBe("page");
    expect(footer.className.split(" ")).toContain("mt-[var(--ui-gap-lg,20px)]");
    expect(footer.querySelectorAll("button")).toHaveLength(2);
  });

  it("不传 footer 不渲染操作条;footerProps 透传,Card 内缺省贴卡片边缘", async () => {
    view = await mount(
      <>
        <FormLayout testId="bare"><Field label="名称"><Input /></Field></FormLayout>
        <FormLayout testId="static" footer={actions} footerProps={{ sticky: false, align: "between", className: "host-footer" }}>
          <Field label="名称"><Input /></Field>
        </FormLayout>
        <Card overflow="visible">
          <FormLayout testId="carded" footer={actions}><Field label="名称"><Input /></Field></FormLayout>
        </Card>
      </>,
    );
    expect(byTestId(view.host, "bare").querySelector("[data-part='form-footer']")).toBeNull();
    const staticFooter = byTestId(view.host, "static-footer");
    expect(staticFooter.hasAttribute("data-sticky")).toBe(false);
    expect(staticFooter.getAttribute("data-align")).toBe("between");
    expect(staticFooter.className.split(" ")).toEqual(expect.arrayContaining(["host-footer", "mt-[var(--ui-gap-lg,20px)]"]));
    expect(byTestId(view.host, "carded-footer").getAttribute("data-placement")).toBe("card");
  });

  it("footer 没有可渲染内容(false / null / 空串 / 空数组)时不渲染操作条,也不给滚动容器写 scroll-padding", async () => {
    const canEdit = false;
    view = await mount(
      <div data-scroller data-scroll-root style={{ overflowY: "auto" }}>
        <FormLayout testId="off" footer={canEdit && actions}><Field label="名称"><Input /></Field></FormLayout>
        <FormLayout testId="empty" footer={[null, false, ""]}><Field label="名称"><Input /></Field></FormLayout>
      </div>,
    );
    expect(view.host.querySelector("[data-part='form-footer']")).toBeNull();
    const scroller = view.host.querySelector("[data-scroller]") as HTMLElement;
    expect(scroller.style.scrollPaddingBottom).toBe("");
  });

  it("紧凑外壳内:操作条在滚动区里、底栏之前(文档流让开底栏),不叠加 offsetBottom", async () => {
    view = await mount(
      <CompactAppFrame testId="frame" tabBar={<nav data-tab-bar />}>
        <FormLayout testId="form" footer={actions}><Field label="名称"><Input /></Field></FormLayout>
      </CompactAppFrame>,
    );
    const footer = byTestId(view.host, "form-footer");
    const main = view.host.querySelector("[data-part='compact-main']") as HTMLElement;
    const tabBar = view.host.querySelector("[data-tab-bar]") as HTMLElement;
    expect(main.contains(footer)).toBe(true);
    expect(main.nextElementSibling).toBe(tabBar);
    expect(footer.hasAttribute("data-offset-bottom")).toBe(false);
    expect(footer.style.getPropertyValue("--easy-form-footer-bottom")).toBe("");
  });
});
