// @vitest-environment happy-dom
/**
 * 用户风险:分组标题与卡片 / 区块标题三套规格(14px 与 16px 混用、说明在线下);无标题时多出一截空标题行;
 * 分组正文不在表单轨道上,上下两组字段边缘对不齐;「高级设置」用一颗描边按钮当披露,读屏不知道展开状态,
 * 收起时字段被卸载、草稿丢失。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { Field, Input } from "./field";
import { FORM_COLUMN_MIN, FormGrid, FormSection } from "./form-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const host = () => (view as MountedView).host;
const part = (root: ParentNode, name: string) => root.querySelector<HTMLElement>(`[data-part='${name}']`);

describe("FormSection 标题带(统一块标题)", () => {
  it("plain:h3 标题 16px(section-title)、说明在发丝线之上、操作靠右,section 由标题命名", async () => {
    view = await mount(
      <FormSection title="基本信息" description="对外展示" actions={<button type="button">编辑</button>} testId="s">
        <span data-test-id="child" />
      </FormSection>,
    );
    const root = byTestId(host(), "s");
    const header = part(root, "form-section-header") as HTMLElement;
    const heading = root.querySelector("h3") as HTMLElement;
    expect(root.tagName).toBe("SECTION");
    expect(root.getAttribute("data-surface")).toBe("plain");
    expect(header.tagName).toBe("HEADER");
    expect(heading.textContent).toBe("基本信息");
    expect(heading.className).toContain("text-section-title");
    expect(heading.className).not.toContain("text-sm");
    // 线上距随「行距」(--ui-card-header-pb),不是固定 pb-3:紧凑档标题才不会离自己的线比离上一块还远。
    expect(header.className).toContain("pb-[var(--ui-card-header-pb,12px)]");
    expect(header.className).not.toContain("pb-3");
    expect(root.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(header.className).toContain("border-hairline");
    expect(header.contains(part(root, "form-section-description"))).toBe(true);
    expect(part(root, "form-section-actions")?.textContent).toBe("编辑");
  });

  it("只有说明:一行 caption,没有空标题行;什么都没有:只有正文", async () => {
    view = await mount(
      <>
        <FormSection description="仅说明" testId="desc"><span /></FormSection>
        <FormSection testId="bare"><span /></FormSection>
      </>,
    );
    const desc = byTestId(host(), "desc");
    expect(desc.querySelector("h3")).toBeNull();
    expect(part(desc, "form-section-header")).toBeNull();
    expect(part(desc, "form-section-description")?.className).toContain("text-caption");
    expect(desc.hasAttribute("aria-labelledby")).toBe(false);
    const bare = byTestId(host(), "bare");
    expect(bare.children).toHaveLength(1);
    expect(bare.firstElementChild?.getAttribute("data-part")).toBe("form-section-grid");
  });

  it("card:Card 包裹,标题走 CardHeader(h3 + 命名 section),说明在标题带里,不再上提 caption", async () => {
    view = await mount(
      <FormSection surface="card" title="交付信息" description="按合同约定" actions={<button type="button">编辑</button>} testId="card">
        <span data-test-id="content" />
      </FormSection>,
    );
    const section = byTestId(host(), "card");
    const card = part(section, "card") as HTMLElement;
    const labelledBy = section.getAttribute("aria-labelledby") as string;
    expect(section.getAttribute("data-surface")).toBe("card");
    expect(card.querySelector("h3")?.textContent).toBe("交付信息");
    expect(section.querySelector(`[id="${labelledBy}"]`)?.textContent).toBe("交付信息");
    expect(part(card, "card-header")?.textContent).toContain("按合同约定");
    expect(section.innerHTML).not.toContain("-mt-2");
    expect(byTestId(card, "content").closest("[data-part='card-body']")).not.toBeNull();
  });
});

describe("FormSection 正文 = 表单列栅格", () => {
  it("正文与 FormGrid 同一套等宽列:直接放 Field 就按 span 取类,标题与正文之间留 --ui-gap-md", async () => {
    view = await mount(
      <FormSection title="工作时间" testId="s">
        <Field label="开始"><Input data-test-id="start" /></Field>
        <Field label="说明" span={2}><Input data-test-id="note" /></Field>
      </FormSection>,
    );
    const grid = part(byTestId(host(), "s"), "form-section-grid") as HTMLElement;
    expect(grid.hasAttribute("data-form-grid")).toBe(true);
    expect(grid.style.getPropertyValue("--form-col")).toBe(FORM_COLUMN_MIN);
    expect(grid.className).toContain("pt-[var(--ui-gap-md,16px)]");
    const field = byTestId(host(), "start").closest("[data-part='field']") as HTMLElement;
    expect(field.className).toContain("@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-1");
    const note = byTestId(host(), "note").closest("[data-part='field']") as HTMLElement;
    expect(note.className).toContain("@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-2");
  });

  it("放在外层 FormGrid 里的分组(及其中的 FormGrid)整行,列宽一致", async () => {
    view = await mount(
      <FormGrid testId="outer">
        <FormSection title="明细" testId="s">
          <FormGrid testId="inner"><Field label="数量"><Input /></Field></FormGrid>
        </FormSection>
      </FormGrid>,
    );
    expect(byTestId(host(), "s").className).not.toContain("col-span");
    expect(byTestId(host(), "inner").style.getPropertyValue("--form-col")).toBe(byTestId(host(), "outer").style.getPropertyValue("--form-col"));
  });
});

describe("FormSection collapsible(高级设置)", () => {
  it("缺省收起:标题行是披露按钮(aria-expanded / aria-controls),正文保持挂载但惰性;点按展开", async () => {
    view = await mount(
      <FormSection collapsible testId="adv">
        <Field label="令牌地址"><Input data-test-id="token" /></Field>
      </FormSection>,
    );
    const root = byTestId(host(), "adv");
    const toggle = byTestId(host(), "adv-toggle");
    expect(root.querySelector("h3")?.contains(toggle)).toBe(true);
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.textContent).toBe("高级设置");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(toggle.getAttribute("aria-controls") as string) as HTMLElement;
    expect(panel.contains(byTestId(host(), "token"))).toBe(true);
    expect(byTestId(host(), "adv-body").getAttribute("data-open")).toBe("false");
    expect(root.getAttribute("data-open")).toBe("false");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(byTestId(host(), "adv-body").getAttribute("data-open")).toBe("true");
    expect(part(root, "form-section-chevron")?.className).toContain("rotate-90");
  });

  it("defaultOpen / 受控 open + onOpenChange;宿主标题、labels 与 locale 覆盖默认文案", async () => {
    const calls: boolean[] = [];
    view = await mount(
      <>
        <FormSection collapsible defaultOpen testId="open"><span /></FormSection>
        <FormSection collapsible open={false} onOpenChange={(next) => calls.push(next)} title="协议端点" testId="ctl"><span /></FormSection>
        <FormSection collapsible labels={{ advanced: "更多选项" }} testId="lbl"><span /></FormSection>
        <UiLocaleProvider locale="en">
          <FormSection collapsible testId="en"><span /></FormSection>
        </UiLocaleProvider>
      </>,
    );
    expect(byTestId(host(), "open-toggle").getAttribute("aria-expanded")).toBe("true");
    const controlled = byTestId(host(), "ctl-toggle");
    expect(controlled.textContent).toBe("协议端点");
    await click(controlled);
    expect(calls).toEqual([true]);
    expect(controlled.getAttribute("aria-expanded")).toBe("false");
    expect(byTestId(host(), "lbl-toggle").textContent).toBe("更多选项");
    expect(byTestId(host(), "en-toggle").textContent).toBe("Advanced");
  });

  it("不可折叠的分组没有披露按钮,正文直接渲染", async () => {
    view = await mount(<FormSection title="基本信息" testId="s"><span /></FormSection>);
    expect(host().querySelector("button")).toBeNull();
    expect(byTestId(host(), "s").hasAttribute("data-open")).toBe(false);
    expect(part(byTestId(host(), "s"), "collapse-reveal")).toBeNull();
  });
});
