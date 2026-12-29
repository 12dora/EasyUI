// @vitest-environment happy-dom
/**
 * GuideTour 「不再显示」菜单。
 * 用户风险:宿主给了 7 天 / 永不选项,选了之后引导却没关、或没走「关闭」路径(已看过记录不写);没给 snooze 的宿主却多出一个按钮。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { GuideTour } from "./guide-tour";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

const OPTIONS = [
  { key: "7d", label: "7 天内" },
  { key: "never", label: "永不" },
];

function byId(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
}

function Page({ snooze, onOpenChange }: { snooze?: { options: typeof OPTIONS; onSelect: (key: string) => void }; onOpenChange?: (open: boolean) => void }) {
  return (
    <MotionPolicy level="none">
      <GuideTour
        testId="tour"
        storageKey="tour-seen"
        open
        onOpenChange={onOpenChange}
        snooze={snooze}
        steps={[{ title: "在这里处理", description: "说明" }]}
      />
    </MotionPolicy>
  );
}

describe("GuideTour snooze", () => {
  it("没传 snooze 时不渲染「不再显示」", async () => {
    view = await mount(<Page />);
    await settle(30);
    expect(byId("tour-step-0")).not.toBeNull();
    expect(byId("tour-snooze")).toBeNull();
  });

  it("传了 snooze:触发钮用目录文案,展开后每个选项有 testId", async () => {
    view = await mount(<Page snooze={{ options: OPTIONS, onSelect: vi.fn() }} />);
    await settle(30);
    const trigger = byId("tour-snooze");
    expect(trigger?.textContent).toBe("不再显示");
    expect(byId("tour-snooze-7d")).toBeNull();
    await click(trigger!);
    expect(byId("tour-snooze-7d")?.textContent).toBe("7 天内");
    expect(byId("tour-snooze-never")?.textContent).toBe("永不");
    // 选项在引导面板里面,不是 body 上的另一个浮层。
    expect(byId("tour-snooze-7d")?.closest(".ant-tour")).not.toBeNull();
  });

  it("展开:触发钮被同一位置的「前缀 + 选项」替换,与标准按钮同在页脚动作行,并聚焦第一个选项", async () => {
    view = await mount(<Page snooze={{ options: OPTIONS, onSelect: vi.fn() }} />);
    await settle(30);
    const actions = byId("tour-snooze")!.parentElement!;
    await click(byId("tour-snooze")!);
    expect(byId("tour-snooze")).toBeNull();
    const group = actions.querySelector<HTMLElement>(".easy-guide-tour-snooze")!;
    expect(group.textContent).toBe("不再显示：7 天内·永不");
    expect(group.parentElement).toBe(actions);
    expect(group.nextElementSibling?.tagName).toBe("BUTTON");
    expect(document.activeElement).toBe(byId("tour-snooze-7d"));
  });

  it("选一项:onSelect(key) 一次,引导按「关闭」收口(onOpenChange(false) + 记为已看过)", async () => {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    view = await mount(<Page snooze={{ options: OPTIONS, onSelect }} onOpenChange={onOpenChange} />);
    await settle(30);
    await click(byId("tour-snooze")!);
    await click(byId("tour-snooze-never")!);
    await settle(30);
    expect(onSelect.mock.calls).toEqual([["never"]]);
    expect(onOpenChange.mock.calls).toEqual([[false]]);
    expect(window.localStorage.getItem("tour-seen")).toBe("1");
  });

  it("英文环境用英文文案", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <GuideTour testId="tour" open locale="en" snooze={{ options: OPTIONS, onSelect: vi.fn() }} steps={[{ title: "Here" }]} />
      </MotionPolicy>,
    );
    await settle(30);
    expect(byId("tour-snooze")?.textContent).toBe("Do not show again");
  });
});
