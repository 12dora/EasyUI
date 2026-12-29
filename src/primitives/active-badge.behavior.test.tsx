// @vitest-environment happy-dom
/**
 * User risk: 启用 / 停用是正常态,不能再画成绿色徽标;但文字必须始终在,表格和页头不能出现空白格。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ActiveBadge, EnabledBadge } from "./active-badge";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("ActiveBadge / EnabledBadge", () => {
  it("on renders muted text (never a success pill), off renders fainter text", async () => {
    view = await mount(
      <>
        <ActiveBadge active activeLabel="在职" inactiveLabel="离职" testId="on" />
        <EnabledBadge enabled={false} enabledLabel="已启用" disabledLabel="已停用" testId="off" />
      </>,
    );
    const on = byTestId(view.host, "on");
    const off = byTestId(view.host, "off");
    expect(on.textContent).toBe("在职");
    expect(on.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft");
    expect(on.dataset.state).toBe("on");
    expect(off.textContent).toBe("已停用");
    expect(off.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-faint");
    expect(off.dataset.state).toBe("off");
    for (const el of [on, off]) {
      expect(el.className).not.toContain("evergreen");
      expect(el.className).not.toContain("border");
      expect(el.className).toContain("whitespace-nowrap");
      expect(el.className).toContain("shrink-0");
      expect(el.dataset.part).not.toBe("badge");
      expect(el.childElementCount).toBe(0);
    }
  });

  it("EnabledBadge on shows its label as plain text too", async () => {
    view = await mount(<EnabledBadge enabled enabledLabel="已配置" disabledLabel="未配置" testId="e" />);
    expect(byTestId(view.host, "e").textContent).toBe("已配置");
    expect(view.host.querySelector("[data-part='badge']")).toBeNull();
  });
});
