// @vitest-environment happy-dom
/**
 * 用户风险(0.8.0 一致性扫尾):宿主 e2e 按 `testId` 一种写法定位(旧的 `data-test-id` / `dataTestId` 别名已于 0.12.0 删除);
 * 宿主要给根节点加类、内联样式、ref,不必再套一层 div 或写 `[data-part=…]` 选择器;叠放的对话框各自传 testId 时
 * 关闭按钮 / 遮罩不再撞同一个 `app-dialog-close`。这里逐个组件钉住这些契约,缺省外观不变。
 */
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ControlSizeProvider } from "../control-size";
import { AppErrorState } from "./app-error-state";
import { AsyncStateTransition } from "./async-state-transition";
import { UserAvatar } from "./avatar";
import { Badge } from "./badge";
import { Card } from "./card";
import { ChartCard } from "./chart-card";
import { CollapsibleRail } from "./collapsible-rail";
import { ConfirmAction } from "./confirm-action";
import { DataRegion } from "./data-region";
import { Dialog } from "./dialog";
import { EmptyState } from "./empty-state";
import { Field, Input } from "./field";
import { Form } from "./form";
import { FormFooter } from "./form-footer";
import { FormGrid, FormSection } from "./form-grid";
import { FormLayout } from "./form-layout";
import { InlineNotice } from "./inline-notice";
import { List, ListRow } from "./list-row";
import { PageHeader } from "./page-header";
import { PanelSurface } from "./panel-surface";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";
import { TabList, TabPanel } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const noop = () => undefined;

async function render(node: Parameters<typeof mount>[0]): Promise<HTMLDivElement> {
  view = await mount(node);
  return view.host;
}

describe("testId:唯一写法", () => {
  it("新增 testId 的组件都落到 data-test-id", async () => {
    installReducedMotion(true);
    const host = await render(
      <div>
        <CollapsibleRail open testId="rail">
          <span />
        </CollapsibleRail>
        <FormGrid testId="grid">
          <span />
        </FormGrid>
        <Form onSubmit={noop} testId="form">
          <span />
        </Form>
        <InlineNotice message="提示" testId="notice" />
        <EmptyState title="暂无数据" testId="empty" />
        <PanelSurface testId="panel">
          <span />
        </PanelSurface>
        <AppErrorState kind="notFound" title="未找到" testId="error" />
        <UserAvatar name="王小明" testId="avatar" />
        <AsyncStateTransition state="ready" loading={null} ready={<span />} testId="async" />
        <TabSwitch idBase="t" activeKey="a" order={["a"]}>
          <TabSwitchPanel tab="a" testId="switch-panel">
            <span />
          </TabSwitchPanel>
        </TabSwitch>
        <TabPanel idBase="p" activeKey="a" testId="tab-panel">
          <span />
        </TabPanel>
        <Input testId="input" />
      </div>,
    );
    for (const id of ["rail", "grid", "form", "notice", "empty", "panel", "error", "avatar", "async", "switch-panel", "tab-panel", "input"]) {
      expect(byTestId(host, id)).toBeTruthy();
    }
    expect(byTestId(host, "form").tagName).toBe("FORM");
    expect(byTestId(host, "input").tagName).toBe("INPUT");
  });

  it("原生控件 Input 的 data-test-id 属性照常透传(原生属性,不是别名)", async () => {
    const host = await render(<Input data-test-id="native-input" />);
    expect(byTestId(host, "native-input").tagName).toBe("INPUT");
  });

  it("AppErrorState 不传 testId 不写死 data-test-id;传了则圆标为 ${testId}-icon", async () => {
    const bare = await render(<AppErrorState kind="unexpected" title="出错了" />);
    expect(bare.querySelector("[data-test-id]")).toBeNull();
    await view?.unmount();
    const host = await render(<AppErrorState kind="unexpected" title="出错了" testId="err" />);
    expect(byTestId(host, "err-icon").getAttribute("aria-hidden")).toBe("true");
  });
});

describe("根节点 className / style 透传", () => {
  it("DataRegion / ChartCard / FormFooter / FormLayout / PageHeader / FormSection 追加类与样式,原有类保留", async () => {
    const host = await render(
      <div>
        <DataRegion state={{ loading: false }} testId="region" className="host-region" style={{ marginTop: 8 }} minHeight={40}>
          <span />
        </DataRegion>
        <ChartCard title="趋势" labels={{ empty: "无", error: "错", retry: "重试" }} testId="chart" className="host-chart" style={{ marginTop: 4 }}>
          <span />
        </ChartCard>
        <FormFooter testId="footer" className="host-footer" style={{ marginTop: 12 }}>
          <span />
        </FormFooter>
        <FormLayout testId="layout" className="host-layout" style={{ marginTop: 16 }}>
          <span />
        </FormLayout>
        <PageHeader title="客户" testId="header" className="host-header" style={{ marginTop: 20 }} />
        <FormSection title="基本信息" testId="section" className="host-section">
          <span />
        </FormSection>
      </div>,
    );
    const region = byTestId(host, "region");
    expect(region.className).toContain("relative flex flex-col gap-3 host-region");
    expect(region.style.marginTop).toBe("8px");
    expect(region.style.minHeight).toBe("40px");
    expect(byTestId(host, "chart").className).toBe("h-full min-w-0 host-chart");
    expect(byTestId(host, "chart").style.marginTop).toBe("4px");
    expect(byTestId(host, "footer").className.split(" ")).toContain("host-footer");
    expect(byTestId(host, "footer").style.marginTop).toBe("12px");
    expect(byTestId(host, "layout").className.split(" ")).toContain("host-layout");
    expect(byTestId(host, "layout").style.marginTop).toBe("16px");
    expect(byTestId(host, "header").className.split(" ")).toEqual(expect.arrayContaining(["host-header"]));
    expect(byTestId(host, "header").style.marginTop).toBe("20px");
    expect(byTestId(host, "section").className.split(" ")).toContain("host-section");
  });

  it("缺省时类名不带多余空格,也不写 style", async () => {
    const host = await render(
      <div>
        <DataRegion state={{ loading: false }} testId="region">
          <span />
        </DataRegion>
        <ChartCard title="趋势" labels={{ empty: "无", error: "错", retry: "重试" }} testId="chart">
          <span />
        </ChartCard>
      </div>,
    );
    expect(byTestId(host, "region").className).toBe("relative flex flex-col gap-3");
    expect(byTestId(host, "region").getAttribute("style")).toBeNull();
    expect(byTestId(host, "chart").className).toBe("h-full min-w-0");
  });
});

describe("Card:id / style / aria-* / ref", () => {
  it("透传到根元素,ref 拿到同一个节点", async () => {
    const ref = createRef<HTMLElement>();
    const host = await render(
      <Card as="section" testId="card" id="card-1" style={{ marginTop: 8 }} aria-labelledby="card-title" ref={ref}>
        <h2 id="card-title">标题</h2>
      </Card>,
    );
    const card = byTestId(host, "card");
    expect(card.tagName).toBe("SECTION");
    expect(card.id).toBe("card-1");
    expect(card.style.marginTop).toBe("8px");
    expect(card.getAttribute("aria-labelledby")).toBe("card-title");
    expect(ref.current).toBe(card);
  });

  it("回调 ref 同样生效", async () => {
    let node: HTMLElement | null = null;
    const host = await render(
      <Card testId="card" ref={(element) => void (node = element)}>
        <span />
      </Card>,
    );
    expect(node).toBe(byTestId(host, "card"));
  });
});

describe("ListRow / Form:ref 与根类名", () => {
  it("ListRow 的 className / style / ref 落在根 li 上", async () => {
    const ref = createRef<HTMLLIElement>();
    const host = await render(
      <List>
        <ListRow title="合同 A" testId="row" className="host-row" style={{ marginTop: 4 }} ref={ref} />
      </List>,
    );
    const row = byTestId(host, "row");
    expect(row.tagName).toBe("LI");
    expect(row.className.split(" ")).toEqual(expect.arrayContaining(["min-w-0", "host-row"]));
    expect(row.style.marginTop).toBe("4px");
    expect(ref.current).toBe(row);
  });

  it("Form 的 ref 指向 form 节点", async () => {
    const ref = createRef<HTMLFormElement>();
    const host = await render(
      <Form onSubmit={noop} testId="form" ref={ref}>
        <span />
      </Form>,
    );
    expect(ref.current).toBe(byTestId(host, "form"));
  });
});

function dialogPart(id: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${id}']`);
}

describe("Dialog:testId 派生子节点 id", () => {
  it("给了 testId:根 / 面板 / 标题 / 关闭 / 遮罩 / 页脚都派生,不再输出固定的 app-dialog-*", async () => {
    await render(
      <Dialog open onClose={noop} title="编辑" labels={{ close: "关闭" }} testId="edit" className="host-dialog" footer={<span />}>
        <p>正文</p>
      </Dialog>,
    );
    for (const part of ["edit", "edit-panel", "edit-title", "edit-close", "edit-overlay", "edit-footer", "edit-header-aside"]) {
      expect(dialogPart(part)).not.toBeNull();
    }
    expect(dialogPart("edit-panel")?.getAttribute("role")).toBe("dialog");
    expect(dialogPart("edit-panel")?.className.split(" ")).toContain("host-dialog");
    expect(dialogPart("app-dialog-close")).toBeNull();
    expect(dialogPart("app-dialog-overlay")).toBeNull();
  });

  it("不给 testId:整个对话框不输出任何 data-test-id(没有固定的 app-dialog-*)", async () => {
    await render(
      <Dialog open onClose={noop} title="编辑" labels={{ close: "关闭" }} footer={<span />}>
        <p>正文</p>
      </Dialog>,
    );
    const root = document.body.querySelector("[data-dialog-phase]");
    expect(root).not.toBeNull();
    expect(root?.hasAttribute("data-test-id")).toBe(false);
    expect(root?.querySelectorAll("[data-test-id]").length).toBe(0);
  });

  it("叠放的两个对话框各自传 testId,关闭按钮不重名", async () => {
    await render(
      <>
        <Dialog open onClose={noop} title="父" labels={{ close: "关闭" }} testId="parent">
          <p />
        </Dialog>
        <Dialog open onClose={noop} title="子" labels={{ close: "关闭" }} testId="child">
          <p />
        </Dialog>
      </>,
    );
    expect(document.body.querySelectorAll("[data-test-id='parent-close']")).toHaveLength(1);
    expect(document.body.querySelectorAll("[data-test-id='child-close']")).toHaveLength(1);
  });

  it("ConfirmAction 的 className 落在对话框面板上,正文 testId 不变", async () => {
    await render(
      <ConfirmAction open onClose={noop} title="删除" labels={{ confirm: "删除", cancel: "取消" }} onConfirm={noop} testId="remove" className="host-confirm" />,
    );
    expect(document.body.querySelector("[role='dialog']")?.className.split(" ")).toContain("host-confirm");
    expect(dialogPart("remove")?.getAttribute("data-part")).toBe("confirm-action");
  });
});

const TABS = [
  { key: "a", label: "概览" },
  { key: "b", label: "明细" },
];

function firstTab(host: HTMLElement): HTMLElement {
  const tab = host.querySelector<HTMLElement>("[role='tab']");
  if (!tab) throw new Error("缺少页签");
  return tab;
}

describe("TabList size", () => {
  it("缺省 md(原外观);size=sm 收紧;跟随 ControlSizeProvider;lg 按 md", async () => {
    const host = await render(
      <div>
        <div data-test-id="md">
          <TabList idBase="md" aria-label="页签" tabs={TABS} activeKey="a" onSelect={noop} />
        </div>
        <div data-test-id="sm">
          <TabList idBase="sm" aria-label="页签" tabs={TABS} activeKey="a" onSelect={noop} size="sm" />
        </div>
        <div data-test-id="ctx">
          <ControlSizeProvider size="sm">
            <TabList idBase="ctx" aria-label="页签" tabs={TABS} activeKey="a" onSelect={noop} />
          </ControlSizeProvider>
        </div>
        <div data-test-id="lg">
          <TabList idBase="lg" aria-label="页签" tabs={TABS} activeKey="a" onSelect={noop} size="lg" />
        </div>
      </div>,
    );
    expect(firstTab(byTestId(host, "md")).className).toContain("px-3 pb-2.5 pt-2 text-body");
    expect(byTestId(host, "md").querySelector("[role='tablist']")?.getAttribute("data-size")).toBe("md");
    expect(firstTab(byTestId(host, "sm")).className).toContain("px-2 pb-1.5 pt-1 text-caption");
    expect(byTestId(host, "ctx").querySelector("[role='tablist']")?.getAttribute("data-size")).toBe("sm");
    expect(byTestId(host, "lg").querySelector("[role='tablist']")?.getAttribute("data-size")).toBe("md");
  });

  it("自带 className 的页签不受 size 影响", async () => {
    const host = await render(
      <TabList idBase="own" aria-label="页签" tabs={[{ key: "a", label: "概览", className: "host-tab" }]} activeKey="a" onSelect={noop} size="sm" />,
    );
    const className = host.querySelector("[role='tab']")?.className ?? "";
    // 宿主皮肤替换尺寸与外观,命中区(easy-hit + 触屏加高)始终保留。
    expect(className).toContain("host-tab");
    expect(className).toContain("easy-hit");
    expect(className).not.toMatch(/\bpx-|\btext-(body|caption)\b/);
  });
});

describe("data-part 锚点", () => {
  it("Badge 缺省 data-part=badge,宿主可覆盖;Field(top)根带 data-part=field", async () => {
    const host = await render(
      <div>
        <Badge testId="plain">已启用</Badge>
        <Badge testId="custom" data-part="custom-badge">已停用</Badge>
        <Field label="名称" testId="field">
          <Input />
        </Field>
      </div>,
    );
    expect(byTestId(host, "plain").getAttribute("data-part")).toBe("badge");
    expect(byTestId(host, "custom").getAttribute("data-part")).toBe("custom-badge");
    expect(byTestId(host, "field").getAttribute("data-part")).toBe("field");
  });
});
