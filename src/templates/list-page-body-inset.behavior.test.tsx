// @vitest-environment happy-dom
/**
 * 用户风险:贴边列表(`ListPageTemplate surface.flush`)正文里的汇总行 / 说明贴在卡片边框上(0.87 前正文区不补内边距),
 * 或补了之后正文里的 Section 再按贴边卡片补第二次、手机无卡片外观时也补。只能靠结构钉住正文区的类与卡片版式作用域。
 */
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Section } from "../primitives/section";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ListPageTemplate } from "./list-page-template";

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

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

describe("ListPageTemplate surface.flush 正文内缩", () => {
  const INSET_VAR = "[--eui-list-inset:var(--ui-card-pad,16px)]";

  it("卡片表面:正文区补回卡片内边距并带 data-inset,与筛选条同一判定", async () => {
    const wide = await render(
      <CompactLayoutProvider compact={false}>
        <ListPageTemplate header="h" filters={<div>筛选</div>} surface={{ flush: true }}>
          <p>共 3 条</p>
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    const body = partOf(wide.host, "template-body");
    expect(classesOf(body)).toContain("px-[var(--ui-card-pad,16px)]");
    expect(classesOf(body)).toContain(INSET_VAR);
    expect(body.getAttribute("data-inset")).toBe("true");
  });

  it("紧凑无卡片外观、framed=never、不贴边:正文区不补、不带 data-inset", async () => {
    const cases = [
      <CompactLayoutProvider key="c" compact>
        <ListPageTemplate header="h" surface={{ flush: true }}>
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
      <ListPageTemplate key="n" header="h" framed="never" surface={{ flush: true }}>
        <table />
      </ListPageTemplate>,
      <CompactLayoutProvider key="p" compact={false}>
        <ListPageTemplate header="h">
          <table />
        </ListPageTemplate>
      </CompactLayoutProvider>,
    ];
    for (const node of cases) {
      const mounted = await render(node);
      const body = partOf(mounted.host, "template-body");
      expect(body.className).not.toMatch(/(^|\s)(ws-md:)?px-/);
      expect(body.hasAttribute("data-inset")).toBe(false);
      await mounted.unmount();
      view = null;
    }
  });

  it("正文里的 Section 不再按贴边卡片补第二次内边距(CardInsetScope)", async () => {
    const { host } = await render(
      <CompactLayoutProvider compact={false}>
        <ListPageTemplate header="h" framed="always" surface={{ flush: true }}>
          <Section title="汇总">共 3 条</Section>
        </ListPageTemplate>
      </CompactLayoutProvider>,
    );
    const sectionBody = partOf(host, "section-body");
    expect(sectionBody.className).not.toMatch(/(^|\s)px-/);
  });

  it("表面未定(服务端首帧):正文区内缩与出血变量都只从 ws-md 起", () => {
    const html = renderToString(
      <ListPageTemplate header="h" surface={{ flush: true }}>
        <table />
      </ListPageTemplate>,
    );
    const host = document.createElement("div");
    host.innerHTML = html;
    const body = partOf(host, "template-body");
    expect(classesOf(body)).toContain("ws-md:px-[var(--ui-card-pad,16px)]");
    expect(classesOf(body)).toContain(`ws-md:${INSET_VAR}`);
  });
});
