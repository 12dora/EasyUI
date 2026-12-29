// @vitest-environment happy-dom
/**
 * User risk: 账户超过一页时第二页点不开、翻页 / 搜索的旧响应覆盖新结果、加载失败报两次错。
 * 列表改为 DataTable + useAsyncData(带 signal),旧适配器(一次返回全部行)在前端分页。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EnterpriseLocalAccountsSurface } from "./index";
import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./local-accounts-labels";
import type { EnterpriseLocalAccountsAdapter, LocalAccountListParams, LocalAccountSummary } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function row(index: number): LocalAccountSummary {
  return {
    id: `la-${index}`,
    username: `user${index}`,
    email: null,
    active: true,
    isAdmin: false,
    totpEnabled: false,
    passkeyCount: 0,
    mustChangePassword: false,
    permissionCount: 0,
    expiresAt: null,
    expired: false,
    createdAt: null,
  };
}

const ALL = Array.from({ length: 45 }, (_, index) => row(index + 1));

function adapterWith(listAccounts: (params?: LocalAccountListParams) => Promise<{ data: LocalAccountSummary[]; meta: { total: number } }>) {
  return { listAccounts, loadPermissionCatalog: () => Promise.resolve([]) } as unknown as EnterpriseLocalAccountsAdapter;
}

async function mountSurface(adapter: EnterpriseLocalAccountsAdapter, extra: { locale?: "zh-CN" | "en"; testId?: string } = { locale: "zh-CN" }) {
  view = await mount(
    <EnterpriseLocalAccountsSurface
      adapter={adapter}
      permissions={{ view: true, manage: false }}
      capabilities={{ isLocalSuperadmin: false, accountId: "me" }}
      {...extra}
    />,
  );
  await settle(30);
  return view;
}

function openButtons(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll("[data-test-id^='enterprise-local-accounts-open-']")).map((el) => el.getAttribute("data-test-id") ?? "");
}

describe("EnterpriseLocalAccountsSurface — 列表分页", () => {
  it("服务端分页:翻到第 2 页时请求 page=2 并显示该页", async () => {
    const listAccounts = vi.fn((params?: LocalAccountListParams) => {
      const page = params?.page ?? 1;
      const size = params?.pageSize ?? 20;
      return Promise.resolve({ data: ALL.slice((page - 1) * size, page * size), meta: { total: ALL.length } });
    });
    const { host } = await mountSurface(adapterWith(listAccounts));
    expect(openButtons(host)).toHaveLength(20);
    const next = host.querySelector(".ant-pagination-item-2 a");
    if (!next) throw new Error("Missing page 2");
    await click(next);
    await settle(30);
    expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 20 }));
    expect(openButtons(host)[0]).toBe("enterprise-local-accounts-open-la-21");
  });

  it("旧适配器一次返回全部行:前端分页,第 3 页只剩 5 行", async () => {
    const { host } = await mountSurface(adapterWith(() => Promise.resolve({ data: ALL, meta: { total: ALL.length } })));
    expect(openButtons(host)).toHaveLength(20);
    const third = host.querySelector(".ant-pagination-item-3 a");
    if (!third) throw new Error("Missing page 3");
    await click(third);
    await settle(30);
    expect(openButtons(host)).toEqual(["la-41", "la-42", "la-43", "la-44", "la-45"].map((id) => `enterprise-local-accounts-open-${id}`));
  });

  it("加载失败显示带重试的提示,不渲染表格", async () => {
    const { host } = await mountSurface(adapterWith(() => Promise.reject(new Error("boom"))));
    expect(host.querySelector("[data-test-id='enterprise-local-accounts-table']")).toBeNull();
    expect(host.textContent).toContain(LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"].loadFailed);
  });

  it("点「刷新」:按钮 busy 转圈、文案不变,表格照常亮 loading;落地后复位", async () => {
    let release: (() => void) | null = null;
    let calls = 0;
    const { host } = await mountSurface(adapterWith(() => {
      calls += 1;
      if (calls === 1) return Promise.resolve({ data: ALL.slice(0, 2), meta: { total: 2 } });
      return new Promise((resolve) => { release = () => resolve({ data: ALL.slice(0, 2), meta: { total: 2 } }); });
    }));
    const refresh = () => host.querySelector<HTMLElement>("[data-test-id='enterprise-local-accounts-refresh']")!;
    expect(refresh().getAttribute("aria-busy")).not.toBe("true");
    await click(refresh());
    await settle(10);
    expect(refresh().getAttribute("aria-busy")).toBe("true");
    expect(refresh().textContent).toBe(LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"].refresh);
    expect(host.querySelector("[data-test-id='enterprise-local-accounts-table'] [aria-busy='true'], [data-test-id='enterprise-local-accounts-table'][aria-busy='true']")).not.toBeNull();
    release!();
    await settle(30);
    expect(refresh().getAttribute("aria-busy")).not.toBe("true");
  });

  it("搜索框在列表卡片的筛选行里;回车生效时请求带去掉首尾空白的关键字并回到第 1 页", async () => {
    const listAccounts = vi.fn((_params?: LocalAccountListParams) => Promise.resolve({ data: ALL.slice(0, 2), meta: { total: 2 } }));
    const { host } = await mountSurface(adapterWith(listAccounts));
    const search = host.querySelector("[data-test-id='enterprise-local-accounts-search']");
    expect(search?.closest("[data-test-id='enterprise-local-accounts-filters']")).not.toBeNull();
    expect(search?.closest("[data-part='template-filters']")).not.toBeNull();
    expect(host.querySelector("[data-part='page-header'] [data-test-id='enterprise-local-accounts-search']")).toBeNull();
    const input = host.querySelector<HTMLInputElement>("[data-test-id='enterprise-local-accounts-search-input']")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, " alice ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await settle(30);
    expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ search: "alice", page: 1 }));
  });

  it("locale=en 取英文文案;testId 派生各部件 id", async () => {
    const { host } = await mountSurface(adapterWith(() => Promise.resolve({ data: ALL.slice(0, 2), meta: { total: 2 } })), {
      locale: "en",
      testId: "accounts",
    });
    expect(host.querySelector("[data-test-id='accounts']")).not.toBeNull();
    expect(host.querySelector("[data-test-id='accounts-refresh']")?.textContent).toContain(LOCAL_ACCOUNTS_LABEL_CATALOG.en.refresh);
    expect(host.querySelector("[data-test-id='accounts-table']")).not.toBeNull();
    expect(host.querySelector("[data-test-id='accounts-open-la-1']")).not.toBeNull();
    expect(host.querySelector("[data-test-id^='enterprise-local-accounts']")).toBeNull();
  });
});

describe("EnterpriseLocalAccountsSurface — 新建弹窗", () => {
  it("到期时间面板展开时按 Esc 只收面板,新建弹窗不关、已填内容保留", async () => {
    const adapter = adapterWith(() => Promise.resolve({ data: [], meta: { total: 0 } }));
    view = await mount(
      <EnterpriseLocalAccountsSurface
        adapter={adapter}
        permissions={{ view: true, manage: true }}
        capabilities={{ isLocalSuperadmin: true, accountId: "me" }}
        locale="zh-CN"
      />,
    );
    await settle(30);
    await click(view.host.ownerDocument.querySelector("[data-test-id='enterprise-local-accounts-create-btn']") as HTMLElement);
    await settle(30);
    const doc = view.host.ownerDocument;
    const dialog = () => doc.querySelector("[data-test-id='enterprise-local-accounts-create-modal']");
    expect(dialog()).not.toBeNull();
    expect(doc.querySelector("[data-test-id='enterprise-local-accounts-create-cancel']")).not.toBeNull();
    const username = doc.querySelector("[data-test-id='enterprise-local-accounts-create-username']") as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(username, "alice");
      username.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(username.value).toBe("alice");
    const picker = doc.querySelector("[data-test-id='enterprise-local-accounts-create-expires-at']")?.closest(".ant-picker") as HTMLElement | null
      ?? (doc.querySelector(".ant-picker") as HTMLElement);
    await act(async () => {
      picker.querySelector("input")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      picker.querySelector("input")?.focus();
      picker.querySelector("input")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle(30);
    expect(doc.querySelector(".ant-picker-dropdown")).not.toBeNull();
    await act(async () => {
      doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    await settle(400);
    expect(dialog()).not.toBeNull();
    expect((doc.querySelector("[data-test-id='enterprise-local-accounts-create-username']") as HTMLInputElement | null)?.value).toBe("alice");
  });
});
