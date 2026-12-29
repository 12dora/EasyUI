// @vitest-environment happy-dom
/**
 * User risk: 服务端会拦的动作被藏起来(用户不知道为什么没有按钮), 或缺 key 的动作被错误显示;
 * 置灰态必须可点并用 toast 说明原因, 与 Button.blockedReason 一致。
 */
import { act, createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { EnterpriseLinkRenderArgs } from "../enterprise/models";
import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { toastBus } from "../toast";
import { GuardedButton } from "./guarded-button";
import { GuardedLink } from "./guarded-link";
import { PermissionProvider, useHasPermission } from "./permission";
import { allowedActionOf } from "./permission-core";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  toastBus.clear();
});

const has = (code: string) => code === "customer.edit";

async function render(node: ReactNode, deniedReason?: string) {
  view = await mount(
    <PermissionProvider has={has} deniedReason={deniedReason}>
      {node}
    </PermissionProvider>,
  );
  return view.host;
}

function toastMessages() {
  return toastBus.getSnapshot().map((t) => `${t.variant}:${t.message}`);
}

async function pressEnter(el: Element) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
}

function Probe({ rule }: { rule: Parameters<typeof useHasPermission>[0] }) {
  return <span data-test-id="probe">{String(useHasPermission(rule))}</span>;
}

describe("useHasPermission", () => {
  it("is true without a provider (UI is advisory, server enforces)", async () => {
    view = await mount(<Probe rule="anything" />);
    expect(byTestId(view.host, "probe").textContent).toBe("true");
  });

  it("uses the provider's has()", async () => {
    const host = await render(<Probe rule={{ allOf: ["customer.edit", "customer.delete"] }} />);
    expect(byTestId(host, "probe").textContent).toBe("false");
  });
});

describe("GuardedButton", () => {
  it("renders a normal Button when allowed", async () => {
    const onClick = vi.fn();
    const host = await render(
      <GuardedButton permission="customer.edit" testId="b" onClick={onClick}>
        编辑
      </GuardedButton>,
    );
    const el = byTestId(host, "b");
    expect(el.tagName).toBe("BUTTON");
    expect(el.getAttribute("aria-disabled")).toBeNull();
    await click(el);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("keeps the caller's blockedReason when allowed", async () => {
    const host = await render(
      <GuardedButton action={{ allowed: true }} blockedReason="请先填写名称" testId="b">
        保存
      </GuardedButton>,
    );
    await click(byTestId(host, "b"));
    expect(toastMessages()).toEqual(["warning:请先填写名称"]);
  });

  it("greys out with the server reason and toasts on click", async () => {
    const onClick = vi.fn();
    const host = await render(
      <GuardedButton action={{ allowed: false, reason: "该客户已归档" }} testId="b" onClick={onClick}>
        删除
      </GuardedButton>,
    );
    const el = byTestId(host, "b") as HTMLButtonElement;
    expect(el.disabled).toBe(false);
    expect(el.getAttribute("aria-disabled")).toBe("true");
    await click(el);
    expect(onClick).not.toHaveBeenCalled();
    expect(toastMessages()).toEqual(["warning:该客户已归档"]);
  });

  it("uses the provider deniedReason for client-side denials", async () => {
    const host = await render(
      <GuardedButton permission="customer.delete" testId="b">
        删除
      </GuardedButton>,
      "无此操作权限",
    );
    await click(byTestId(host, "b"));
    expect(toastMessages()).toEqual(["warning:无此操作权限"]);
  });

  it("uses native disabled when forced disabled without a reason", async () => {
    const host = await render(
      <GuardedButton permission="customer.delete" denied="disabled" testId="b">
        删除
      </GuardedButton>,
    );
    const el = byTestId(host, "b") as HTMLButtonElement;
    expect(el.disabled).toBe(true);
  });

});

describe("GuardedButton: text and hidden modes", () => {
  it("renders plain text in text mode", async () => {
    const host = await render(
      <GuardedButton action={{ allowed: false, reason: "该客户已归档" }} denied="text" testId="b">
        删除
      </GuardedButton>,
    );
    const el = byTestId(host, "b");
    expect(el.tagName).toBe("SPAN");
    expect(el.dataset.part).toBe("guarded-text");
    expect(el.className).toContain("text-ink-faint");
    expect(el.getAttribute("title")).toBe("该客户已归档");
    expect(el.textContent).toBe("删除");
  });

  it.each([
    ["enabled", { action: { allowed: true } }],
    ["disabled with reason", { action: { allowed: false, reason: "该客户已归档" } }],
    ["disabled without reason", { action: { allowed: false }, denied: "disabled" as const }],
  ])("forwards ref to the <button> when %s", async (_name, props) => {
    const ref = createRef<HTMLButtonElement>();
    const host = await render(
      <GuardedButton ref={ref} {...props} testId="b">
        删除
      </GuardedButton>,
    );
    expect(ref.current).toBe(byTestId(host, "b"));
    expect(ref.current?.tagName).toBe("BUTTON");
  });

  it("text mode keeps className, id and aria-* on the span", async () => {
    const host = await render(
      <GuardedButton permission="customer.delete" denied="text" className="ml-auto" id="del" aria-describedby="hint" testId="b">
        删除
      </GuardedButton>,
    );
    const el = byTestId(host, "b");
    expect(el.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-ink-faint", "ml-auto"]));
    expect(el.id).toBe("del");
    expect(el.getAttribute("aria-describedby")).toBe("hint");
    expect(el.dataset.part).toBe("guarded-text");
  });

  it("hides an action missing from loaded allowed_actions via allowedActionOf", async () => {
    const actions = [{ key: "edit", allowed: true }];
    const host = await render(
      <>
        <GuardedButton action={allowedActionOf(actions, "edit")} testId="edit">
          编辑
        </GuardedButton>
        <GuardedButton action={allowedActionOf(actions, "delete")} testId="delete">
          删除
        </GuardedButton>
      </>,
    );
    expect(byTestId(host, "edit").tagName).toBe("BUTTON");
    expect(host.querySelector("[data-test-id='delete']")).toBeNull();
  });

  it.each([
    ["missing allowed_actions key", { action: null, denied: "disabled" as const }],
    ["denied without reason", { permission: "customer.delete" }],
  ])("renders nothing for %s", async (_name, props) => {
    const host = await render(
      <GuardedButton {...props} testId="b">
        删除
      </GuardedButton>,
    );
    expect(host.querySelector("button")).toBeNull();
    expect(host.textContent).toBe("");
  });
});

describe("GuardedLink", () => {
  it("renders a plain anchor by default when allowed", async () => {
    const host = await render(
      <GuardedLink href="/app/customers/1" permission="customer.edit" testId="l" className="underline">
        客户详情
      </GuardedLink>,
    );
    const el = byTestId(host, "l");
    expect(el.tagName).toBe("A");
    expect(el.getAttribute("href")).toBe("/app/customers/1");
    expect(el.className).toBe("underline");
  });

  it("passes href/className/testId to renderLink", async () => {
    const renderLink = vi.fn((args: EnterpriseLinkRenderArgs) => (
      <a data-custom="true" href={args.href} data-test-id={args.testId} className={args.className}>
        {args.children}
      </a>
    ));
    const host = await render(
      <GuardedLink href="/app/x" testId="l" className="c" renderLink={renderLink}>
        前往
      </GuardedLink>,
    );
    expect(renderLink).toHaveBeenCalledWith(expect.objectContaining({ href: "/app/x", className: "c", testId: "l" }));
    expect(byTestId(host, "l").dataset.custom).toBe("true");
  });

  it("greys out with a reason, toasting on click and Enter", async () => {
    const host = await render(
      <GuardedLink href="/app/x" action={{ allowed: false, reason: "仅负责人可查看" }} testId="l">
        合同
      </GuardedLink>,
    );
    const el = byTestId(host, "l");
    expect(el.tagName).toBe("SPAN");
    expect(el.getAttribute("role")).toBe("link");
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.getAttribute("tabindex")).toBe("0");
    expect(el.dataset.part).toBe("guarded-link");
    expect(el.className).toContain("cursor-not-allowed");
    expect(el.getAttribute("title")).toBe("仅负责人可查看");
    expect(host.querySelector("a")).toBeNull();
    await click(el);
    expect(toastMessages()).toEqual(["warning:仅负责人可查看"]);
    toastBus.clear();
    await pressEnter(el);
    expect(toastMessages()).toEqual(["warning:仅负责人可查看"]);
  });

  it("takes a reasonless disabled link out of the tab order", async () => {
    const host = await render(
      <GuardedLink href="/app/x" permission="customer.delete" denied="disabled" testId="l">
        合同
      </GuardedLink>,
    );
    const el = byTestId(host, "l");
    expect(el.getAttribute("tabindex")).toBe("-1");
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.getAttribute("title")).toBeNull();
    await click(el);
    expect(toastMessages()).toEqual([]);
  });

  it("honours deniedToastVariant=error", async () => {
    const host = await render(
      <GuardedLink href="/app/x" permission="customer.delete" testId="l" deniedToastVariant="error">
        合同
      </GuardedLink>,
      "无此操作权限",
    );
    await click(byTestId(host, "l"));
    expect(toastMessages()).toEqual(["error:无此操作权限"]);
  });

  it("renders plain text in text mode", async () => {
    const host = await render(
      <GuardedLink href="/app/x" permission="customer.delete" denied="text" testId="l">
        合同
      </GuardedLink>,
    );
    const el = byTestId(host, "l");
    expect(el.tagName).toBe("SPAN");
    expect(el.getAttribute("role")).toBeNull();
    expect(el.textContent).toBe("合同");
  });

  it("renders nothing when hidden", async () => {
    const host = await render(
      <GuardedLink href="/app/x" action={null} testId="l">
        合同
      </GuardedLink>,
    );
    expect(host.textContent).toBe("");
  });
});

describe("server denial without a reason (default reason)", () => {
  async function pressDenied(node: ReactNode) {
    view = await mount(node);
    const el = byTestId(view.host, "b");
    expect(el.getAttribute("aria-disabled")).toBe("true");
    await click(el);
    return toastMessages();
  }

  const button = (
    <GuardedButton action={{ allowed: false }} testId="b">
      删除
    </GuardedButton>
  );

  it("no provider → disabled with zh-CN default", async () => {
    expect(await pressDenied(button)).toEqual(["warning:当前不可用"]);
  });

  it("provider without labels → zh-CN default", async () => {
    expect(await pressDenied(<PermissionProvider has={has}>{button}</PermissionProvider>)).toEqual(["warning:当前不可用"]);
  });

  it("en locale → English default", async () => {
    const node = (
      <PermissionProvider has={has} locale="en">
        {button}
      </PermissionProvider>
    );
    expect(await pressDenied(node)).toEqual(["warning:Unavailable"]);
  });

  it("provider deniedReason (client-rule reason) is NOT used for server denials", async () => {
    const node = (
      <PermissionProvider has={has} deniedReason="无此操作权限">
        {button}
      </PermissionProvider>
    );
    expect(await pressDenied(node)).toEqual(["warning:当前不可用"]);
  });

  it("labels.actionDenied wins over deniedReason", async () => {
    const node = (
      <PermissionProvider has={has} deniedReason="无此操作权限" labels={{ actionDenied: "暂不可操作" }}>
        {button}
      </PermissionProvider>
    );
    expect(await pressDenied(node)).toEqual(["warning:暂不可操作"]);
  });

  it("explicit action reason wins", async () => {
    const node = (
      <PermissionProvider has={has} labels={{ actionDenied: "暂不可操作" }}>
        <GuardedButton action={{ allowed: false, reason: "该客户已归档" }} testId="b">
          删除
        </GuardedButton>
      </PermissionProvider>
    );
    expect(await pressDenied(node)).toEqual(["warning:该客户已归档"]);
  });

  it("denied=hidden still hides", async () => {
    const host = await render(
      <GuardedButton action={{ allowed: false }} denied="hidden" testId="b">
        删除
      </GuardedButton>,
    );
    expect(host.querySelector("button")).toBeNull();
  });

  it("client rule denial keeps hiding without deniedReason", async () => {
    const host = await render(
      <GuardedButton permission="customer.delete" testId="b">
        删除
      </GuardedButton>,
    );
    expect(host.querySelector("button")).toBeNull();
  });
});
