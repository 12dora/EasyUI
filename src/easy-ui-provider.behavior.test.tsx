// @vitest-environment happy-dom
/**
 * User risk: 宿主只想在根部挂一次 Provider,结果某一层没接上(语言、路由、时钟、动效、尺寸之一失效),
 * 或没给的属性也挂了一层、把外层设置覆盖成缺省值。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "./enterprise/behavior-test-utils";
import { useAppClock } from "./clock";
import { createAppClock, SYSTEM_CLOCK } from "./clock-core";
import { ControlSizeProvider, useControlSize } from "./control-size";
import { EasyUIProvider } from "./easy-ui-provider";
import { useMotionLevel } from "./motion-policy";
import { useEasyRouter } from "./router/router";
import { UiLocaleProvider, useUiLocale } from "./ui-locale";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

interface Seen {
  locale: string | undefined;
  clockIsSystem: boolean;
  today: string;
  motion: string;
  size: string;
  navigate: (href: string) => void;
}

let seen: Seen | null = null;
function Probe() {
  const clock = useAppClock();
  seen = {
    locale: useUiLocale(),
    clockIsSystem: clock === SYSTEM_CLOCK,
    today: clock.today(),
    motion: useMotionLevel(),
    size: useControlSize(),
    navigate: useEasyRouter().navigate,
  };
  return <span data-test-id="probe" />;
}

describe("EasyUIProvider", () => {
  it("每个属性喂给对应的 Provider", async () => {
    const navigate = vi.fn();
    const clock = createAppClock({ fixedDate: "2026-10-16" });
    view = await mount(
      <EasyUIProvider locale="en-US" router={{ navigate }} clock={clock} motionLevel="subtle" size="sm">
        <Probe />
      </EasyUIProvider>,
    );
    expect(seen).toMatchObject({ locale: "en", clockIsSystem: false, today: "2026-10-16", motion: "subtle", size: "sm" });
    seen!.navigate("/app");
    expect(navigate).toHaveBeenCalledWith("/app");
  });

  it("不给的属性不挂那一层:沿用外层或库内缺省", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <ControlSizeProvider size="lg">
          <EasyUIProvider>
            <Probe />
          </EasyUIProvider>
        </ControlSizeProvider>
      </UiLocaleProvider>,
    );
    expect(seen).toMatchObject({ locale: "en", clockIsSystem: true, motion: "default", size: "lg" });
    expect(view.host.querySelector('[data-test-id="probe"]')).not.toBeNull();
  });
});
