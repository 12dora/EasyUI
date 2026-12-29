// @vitest-environment happy-dom
/**
 * 用户风险:通知被删除 / 在「只看未读」里被读掉时整行瞬间消失,下面的行上跳。
 * 列表要像 ListRow 一样先收起(不可点)再移除;motion="none" 或减少动态时立即移除。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MOTION_PRESETS } from "../motion-policy";
import { installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import type { EnterpriseNotification } from "./models";
import { EnterpriseNotificationList, type EnterpriseNotificationListProps } from "./notification-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = { title: "通知", empty: "暂无通知", loadFailed: "加载失败", retry: "重试", refresh: "刷新", readAll: "全部已读", markRead: "标记已读" };

const N1: EnterpriseNotification = { id: "n1", title: "合同待审批", unread: true };
const N2: EnterpriseNotification = { id: "n2", title: "发货已完成", unread: true };
const N3: EnterpriseNotification = { id: "n3", title: "回款已到账", unread: true };
const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

function list(items: EnterpriseNotification[], overrides: Partial<EnterpriseNotificationListProps> = {}) {
  return <EnterpriseNotificationList labels={labels} items={items} loading={false} error={false} onRefresh={vi.fn()} onRead={vi.fn()} {...overrides} />;
}

function titles(host: ParentNode): (string | null)[] {
  return Array.from(host.querySelectorAll("[data-part='row'] [data-part='title']")).map((node) => node.textContent);
}

function presenceOf(host: ParentNode, title: string): HTMLElement {
  const wrapper = Array.from(host.querySelectorAll<HTMLElement>("[data-part='row-presence']")).find((node) => node.textContent?.includes(title));
  if (!wrapper) throw new Error(`no row ${title}`);
  return wrapper;
}

describe("EnterpriseNotificationList 行退场", () => {
  it("被移除的通知先收起(inert、分隔线透明)再移除,其余行顺序不变", async () => {
    view = await mount(list([N1, N2, N3]));
    await view.rerender(list([N1, N3]));
    expect(titles(view.host)).toEqual(["合同待审批", "发货已完成", "回款已到账"]);
    const leaving = presenceOf(view.host, "发货已完成");
    expect(leaving.getAttribute("data-exiting")).toBe("true");
    expect(leaving.className).toContain("data-[exiting=true]:border-transparent");
    const collapse = leaving.querySelector<HTMLElement>("[data-part='collapse-reveal'], .easy-collapse");
    expect(collapse?.getAttribute("data-open")).toBe("false");
    expect(collapse?.hasAttribute("inert")).toBe(true);

    await settle(exitMs + 40);
    expect(titles(view.host)).toEqual(["合同待审批", "回款已到账"]);
  });

  it('motion="none" 立即移除', async () => {
    view = await mount(list([N1, N2], { motion: "none" }));
    await view.rerender(list([N1], { motion: "none" }));
    expect(titles(view.host)).toEqual(["合同待审批"]);
  });
});
