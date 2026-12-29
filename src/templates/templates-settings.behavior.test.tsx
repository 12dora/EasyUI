// @vitest-environment happy-dom
/**
 * 用户风险:设置页(左说明右内容)两栏错位、导航晚到时分组重挂载丢输入、分组间距随手写 —— 不报错,只能靠结构钉住。
 * (从 templates.behavior.test.tsx 拆出,公共部件与其相同。)
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SettingsGroup } from "./settings-group";
import { SettingsPageTemplate } from "./settings-page-template";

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

describe("SettingsPageTemplate", () => {
  it("默认(0.70)占满工作区、左对齐、不标窄档;无导航时不渲染两栏", async () => {
    const { host } = await render(
      <SettingsPageTemplate testId="settings" header="设置">
        <section>外观</section>
      </SettingsPageTemplate>,
    );
    const root = byTestId(host, "settings");
    expect(root.getAttribute("data-template")).toBe("settings");
    expect(classesOf(root)).toContain("w-full");
    expect(classesOf(root).some((name) => name.includes("max-w-") || name === "mx-auto")).toBe(false);
    expect(root.hasAttribute("data-page-width")).toBe(false);
    expect(partOf(host, "template-body").getAttribute("data-max-width")).toBe("full");
    expect(hasPart(host, "template-nav")).toBe(false);
    expect(classesOf(partOf(host, "template-columns"))).not.toContain("grid");
    expect(regionOrder(root)).toEqual(["template-header", "template-columns", "template-body"]);
  });

  it("maxWidth=lg 恢复 0.70 前的 64rem 居中,标 data-page-width=narrow;narrowReason 落在 data-width-reason", async () => {
    const { host } = await render(
      <SettingsPageTemplate testId="settings" header="设置" maxWidth="lg" narrowReason=" 独立偏好页 ">
        <section>外观</section>
      </SettingsPageTemplate>,
    );
    const root = byTestId(host, "settings");
    expect(classesOf(root)).toEqual(expect.arrayContaining(["mx-auto", "w-full", "max-w-5xl"]));
    expect(root.getAttribute("data-page-width")).toBe("narrow");
    expect(root.getAttribute("data-width-reason")).toBe("独立偏好页");
  });

  it("footer(整页 SaveBar)排在分组之后、是模板根的直接区域(与页头同宽),包裹层不生成盒子", async () => {
    const { host } = await render(
      <SettingsPageTemplate testId="settings" header="设置" nav={<a href="#a">外观</a>} footer={<div data-test-id="bar">保存栏</div>}>
        <section>外观</section>
      </SettingsPageTemplate>,
    );
    const root = byTestId(host, "settings");
    const footer = partOf(host, "template-footer");
    expect(footer.parentElement).toBe(root);
    expect(classesOf(footer)).toContain("contents");
    expect(footer.contains(byTestId(host, "bar"))).toBe(true);
    expect(regionOrder(root)).toEqual(["template-header", "template-columns", "template-nav", "template-body", "template-footer"]);
  });

  it("maxWidth=md 收窄且居中;导航 16rem 在左,ws-xl 起显示并吸顶,限宽加上导航宽(分组栏不变窄)", async () => {
    const { host } = await render(
      <SettingsPageTemplate testId="settings" header="设置" maxWidth="md" navLabel="设置分组" nav={<a href="#appearance">外观</a>}>
        <section>外观</section>
      </SettingsPageTemplate>,
    );
    expect(classesOf(byTestId(host, "settings"))).toEqual(expect.arrayContaining(["mx-auto", "max-w-3xl", "ws-xl:max-w-[65.5rem]"]));
    expect(byTestId(host, "settings").hasAttribute("data-width-reason")).toBe(false);
    const columns = partOf(host, "template-columns");
    expect(classesOf(columns)).toContain("ws-xl:grid-cols-[16rem_minmax(0,1fr)]");
    const nav = partOf(columns, "template-nav");
    expect(nav.tagName).toBe("NAV");
    expect(nav.getAttribute("aria-label")).toBe("设置分组");
    expect(classesOf(nav)).toEqual(expect.arrayContaining(["hidden", "ws-xl:block", "ws-xl:sticky", "ws-xl:top-0"]));
    expect(classesOf(nav)).not.toContain("ws-xl:top-4");
    expect(columns.firstElementChild).toBe(nav);
  });

  it("constrain=body:页头(页签)满宽不限,只有正文限宽居中", async () => {
    const { host } = await render(
      <SettingsPageTemplate testId="settings" header={<div data-test-id="tabs">页签</div>} maxWidth="lg" constrain="body" nav={<a href="#a">外观</a>}>
        <section>外观</section>
      </SettingsPageTemplate>,
    );
    const root = byTestId(host, "settings");
    expect(classesOf(root)).toContain("w-full");
    expect(classesOf(root).some((name) => name.includes("max-w-") || name === "mx-auto")).toBe(false);
    expect(partOf(host, "template-header").contains(byTestId(host, "tabs"))).toBe(true);
    expect(classesOf(partOf(host, "template-columns"))).toEqual(expect.arrayContaining(["mx-auto", "w-full", "max-w-5xl", "ws-xl:max-w-[81.5rem]"]));
  });
});

describe("SettingsPageTemplate maxWidth=full", () => {
  it.each(["page", "body"] as const)("constrain=%s:根与正文都不限宽、不居中,分组栏标 data-max-width=full,导航布局不变", async (constrain) => {
    const { host } = await render(
      <SettingsPageTemplate testId="settings" header="设置" maxWidth="full" constrain={constrain} nav={<a href="#a">外观</a>}>
        <section>外观</section>
      </SettingsPageTemplate>,
    );
    const columns = partOf(host, "template-columns");
    for (const node of [byTestId(host, "settings"), columns]) {
      expect(classesOf(node).some((name) => name.includes("max-w-") || name === "mx-auto")).toBe(false);
    }
    expect(classesOf(byTestId(host, "settings"))).toContain("w-full");
    expect(classesOf(columns)).toContain("ws-xl:grid-cols-[16rem_minmax(0,1fr)]");
    expect(partOf(host, "template-body").getAttribute("data-max-width")).toBe("full");
  });

  it("有上限的档位不标 data-max-width", async () => {
    const { host } = await render(<SettingsPageTemplate header="设置" maxWidth="lg"><section>外观</section></SettingsPageTemplate>);
    expect(partOf(host, "template-body").hasAttribute("data-max-width")).toBe(false);
  });
});

describe("SettingsGroup(左说明右内容)", () => {
  it("两栏:左 1fr 标题 + 说明 + 组操作,右 2fr 内容;分组自身 ≥ 47rem 并排,更窄上下排", async () => {
    const { host } = await render(
      <SettingsGroup title="通知" description="选择哪些事件需要提醒你" actions={<a href="#more">了解更多</a>} testId="group" titleTestId="group-title">
        <div data-test-id="card">卡片</div>
      </SettingsGroup>,
    );
    const root = byTestId(host, "group");
    expect(root.tagName).toBe("SECTION");
    expect(root.getAttribute("data-part")).toBe("settings-group");
    expect(classesOf(root)).toContain("@container/settings-group");
    const grid = partOf(host, "settings-group-grid");
    expect(grid.parentElement).toBe(root);
    expect(classesOf(grid)).toEqual(
      expect.arrayContaining(["grid", "grid-cols-1", "@min-[47rem]/settings-group:grid-cols-[minmax(12rem,1fr)_minmax(33rem,2fr)]"]),
    );
    const title = byTestId(host, "group-title");
    expect(title.tagName).toBe("H2");
    expect(title.textContent).toBe("通知");
    expect(classesOf(title)).toEqual(expect.arrayContaining(["text-card-title", "font-semibold"]));
    const heading = partOf(host, "settings-group-heading");
    expect(heading.contains(partOf(host, "settings-group-description"))).toBe(true);
    expect(heading.contains(partOf(host, "settings-group-actions"))).toBe(true);
    expect(partOf(host, "settings-group-content").contains(byTestId(host, "card"))).toBe(true);
    // 组内卡片之间与竖排时说明 → 内容随「行距」;两栏间距 gap-x-8 是两栏档推导的输入,不随密度。
    expect(classesOf(partOf(host, "settings-group-content"))).toContain("gap-[var(--ui-gap-lg,16px)]");
    expect(classesOf(partOf(host, "settings-group-grid"))).toEqual(expect.arrayContaining(["gap-x-8", "gap-y-[var(--ui-gap-lg,16px)]"]));
    expect(grid.firstElementChild).toBe(heading);
  });

  it("无说明 / 无操作不渲染空节点;titleAs 切换标题元素", async () => {
    const { host } = await render(
      <SettingsGroup title="安全" titleAs="h3">
        x
      </SettingsGroup>,
    );
    expect(hasPart(host, "settings-group-description")).toBe(false);
    expect(hasPart(host, "settings-group-actions")).toBe(false);
    expect(partOf(host, "settings-group-title").tagName).toBe("H3");
  });

  it("组与组之间用发丝线分隔,首组不画", async () => {
    const { host } = await render(
      <SettingsGroup title="安全" testId="g">
        x
      </SettingsGroup>,
    );
    expect(classesOf(byTestId(host, "g"))).toEqual(expect.arrayContaining(["border-t", "border-hairline-soft", "pt-[var(--ui-section-gap,24px)]", "first:border-t-0", "first:pt-0"]));
  });

  it("有无导航都是同一套分组几何(按分组自身宽切换,不看工作区档)", async () => {
    const { host } = await render(
      <>
        <SettingsPageTemplate testId="with" header="设置" nav={<a href="#a">外观</a>}>
          <SettingsGroup title="外观" testId="g-nav">
            x
          </SettingsGroup>
        </SettingsPageTemplate>
        <SettingsPageTemplate testId="without" header="设置">
          <SettingsGroup title="外观" testId="g-plain">
            x
          </SettingsGroup>
        </SettingsPageTemplate>
      </>,
    );
    const gridOf = (id: string) => byTestId(host, id).querySelector("[data-part='settings-group-grid']")!.className;
    expect(gridOf("g-nav")).toBe(gridOf("g-plain"));
    expect(gridOf("g-nav")).not.toMatch(/ws-(?:lg|xl):grid-cols/);
  });

  it("模板主体里分组纵向排列,组间距 = 分区间距(--ui-section-gap,随行距)", async () => {
    const { host } = await render(
      <SettingsPageTemplate header="设置">
        <SettingsGroup title="a">x</SettingsGroup>
        <SettingsGroup title="b">y</SettingsGroup>
      </SettingsPageTemplate>,
    );
    expect(classesOf(partOf(host, "template-body"))).toEqual(expect.arrayContaining(["flex", "flex-col", "gap-[var(--ui-section-gap,24px)]"]));
  });
});
