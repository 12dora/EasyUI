// @vitest-environment happy-dom
/**
 * 用户风险:卡片列表的分页器与表格分页器长得不一样(没有页容量选择、「条/页」文案缺失或不随语言)、
 * 一页放得下还显示分页器、翻页回调参数不对。渲染真实 antd Pagination(不 mock)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ListPagination } from "./list-pagination";
import { EasyAntdProviderEn } from "./provider-en";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("ListPagination", () => {
  it("一页放得下默认不渲染;hideOnSinglePage={false} 才渲染", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={8} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(view.host.querySelector("[data-test-id='pager']")).toBeNull();
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={8} hideOnSinglePage={false} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination")).not.toBeNull();
  });

  it("点页码回调 (page, pageSize);当前页高亮", async () => {
    const onChange = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} onChange={onChange} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const root = byTestId(view.host, "pager");
    expect(root.querySelector(".ant-pagination-item-active")?.textContent).toBe("1");
    await click(root.querySelector(".ant-pagination-item-2") as HTMLElement);
    expect(onChange).toHaveBeenCalledWith(2, 20);
  });

  it("与表格分页器同款:页容量选择显示「条/页」,英文随语言,labels 可覆盖;缺省紧凑尺寸", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const root = byTestId(view.host, "pager");
    expect(root.querySelector(".ant-pagination-options")?.textContent).toContain("20 条/页");
    expect(root.querySelector(".ant-pagination")?.classList.contains("ant-pagination-mini")).toBe(true);
    expect(root.classList.contains("eui-list-pagination")).toBe(true);

    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <ListPagination page={1} pageSize={50} total={95} onChange={() => undefined} testId="pager" locale="en" />
      </EasyAntdProviderEn>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination-options")?.textContent).toContain("50 / page");

    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <ListPagination page={1} pageSize={50} total={95} onChange={() => undefined} testId="pager" labels={{ pageSize: "per page" }} size="md" />
      </EasyAntdProviderEn>,
    );
    const custom = byTestId(view.host, "pager");
    expect(custom.querySelector(".ant-pagination-options")?.textContent).toContain("50 per page");
    expect(custom.querySelector(".ant-pagination")?.classList.contains("ant-pagination-mini")).toBe(false);
  });
});

describe("ListPagination 总数、跳页与简洁模式", () => {
  it("showTotal=true 按语言显示总数文案,函数形式自定义,labels.total 可覆盖", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} showTotal onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination-total-text")?.textContent).toBe("共 95 条");
    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <ListPagination page={1} pageSize={20} total={95} showTotal locale="en" onChange={() => undefined} testId="pager" />
      </EasyAntdProviderEn>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination-total-text")?.textContent).toBe("95 items");
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={2} pageSize={20} total={95} showTotal={(count, range) => `${range[0]}-${range[1]} / ${count}`} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination-total-text")?.textContent).toBe("21-40 / 95");
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} showTotal labels={{ total: (count) => `${count} 条记录` }} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination-total-text")?.textContent).toBe("95 条记录");
  });

  it("缺省不显示总数与跳页;showQuickJumper 显示跳页;showSizeChanger={false} 去掉页容量选择", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const plain = byTestId(view.host, "pager");
    expect(plain.querySelector(".ant-pagination-total-text")).toBeNull();
    expect(plain.querySelector(".ant-pagination-options-quick-jumper")).toBeNull();
    expect(plain.querySelector(".ant-pagination-options-size-changer")).not.toBeNull();
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} showQuickJumper showSizeChanger={false} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const custom = byTestId(view.host, "pager");
    expect(custom.querySelector(".ant-pagination-options-quick-jumper")).not.toBeNull();
    expect(custom.querySelector(".ant-pagination-options-size-changer")).toBeNull();
  });

  it("simple 为简洁模式", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={2} pageSize={20} total={95} simple onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const root = byTestId(view.host, "pager");
    expect(root.querySelector(".ant-pagination-simple")).not.toBeNull();
    expect(root.querySelector(".ant-pagination-item-2")).toBeNull();
  });
});

describe("ListPagination 禁用、语言与尺寸", () => {
  it("disabled 整体禁用:不触发 onChange", async () => {
    const onChange = vi.fn();
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} disabled onChange={onChange} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const root = byTestId(view.host, "pager");
    expect(root.querySelector(".ant-pagination-disabled")).not.toBeNull();
    expect(root.getAttribute("aria-disabled")).toBe("true");
    expect(root.hasAttribute("inert")).toBe(true);
    await click(root.querySelector(".ant-pagination-item-2") as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} onChange={onChange} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").hasAttribute("aria-disabled")).toBe(false);
    expect(byTestId(view.host, "pager").hasAttribute("inert")).toBe(false);
  });

  it("组件 locale 与 provider 语言不同:跳页与翻页按钮名称跟组件走,labels 可覆盖", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={2} pageSize={20} total={95} showQuickJumper locale="en" onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const root = byTestId(view.host, "pager");
    expect(root.querySelector(".ant-pagination-options-quick-jumper")?.textContent).toContain("Go to");
    expect(root.querySelector(".ant-pagination-options-quick-jumper")?.textContent).toContain("Page");
    expect(root.querySelector(".ant-pagination-options-quick-jumper input")?.getAttribute("aria-label")).toBe("Page");
    expect(root.querySelector(".ant-pagination-prev")?.getAttribute("title")).toBe("Previous page");
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={2} pageSize={20} total={95} showQuickJumper labels={{ jumpTo: "转到" }} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination-options-quick-jumper")?.textContent).toContain("转到");
  });

  it("根是带可访问名称的 nav,名称随语言、可覆盖", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const zh = byTestId(view.host, "pager");
    expect(zh.tagName).toBe("NAV");
    expect(zh.getAttribute("aria-label")).toBe("分页");
    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <ListPagination page={1} pageSize={20} total={95} locale="en" onChange={() => undefined} testId="pager" />
      </EasyAntdProviderEn>,
    );
    expect(byTestId(view.host, "pager").getAttribute("aria-label")).toBe("Pagination");
    await view.rerender(
      <EasyAntdProviderEn layer={false}>
        <ListPagination page={1} pageSize={20} total={95} labels={{ navigation: "Results pages" }} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderEn>,
    );
    expect(byTestId(view.host, "pager").getAttribute("aria-label")).toBe("Results pages");
  });

  it("size=2xs 带半高根类 easy-size-2xs(与 Field 适配件同名),其余尺寸没有", async () => {
    view = await mount(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} size="2xs" onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    const half = byTestId(view.host, "pager").querySelector(".ant-pagination");
    expect(half?.classList.contains("easy-size-2xs")).toBe(true);
    expect(half?.classList.contains("ant-pagination-mini")).toBe(true);
    await view.rerender(
      <EasyAntdProviderZh layer={false}>
        <ListPagination page={1} pageSize={20} total={95} onChange={() => undefined} testId="pager" />
      </EasyAntdProviderZh>,
    );
    expect(byTestId(view.host, "pager").querySelector(".ant-pagination")?.classList.contains("easy-size-2xs")).toBe(false);
  });
});
