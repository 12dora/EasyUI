"use client";

import { useCallback, useId, useSyncExternalStore, type ChangeEvent } from "react";

import { clearAsyncDataCache } from "../data/async-data-cache";
import type { UiLocale } from "../label-locale";
import { Select } from "../primitives/field";
import { useEasyRouter } from "../router/router";
import { useDefaultLabels } from "../use-default-labels";
import { DEMO_ROLE_SWITCH_LABEL_CATALOG, type DemoRoleSwitchLabels } from "./demo-role-switch-labels";
import type { DemoIdentity } from "./identity";
import { useCrossTabDemoRole } from "./use-cross-tab-demo-role";

/**
 * 当前演示身份。服务端与水合首帧固定 `defaultRole`，避免与本机存储不一致的水合告警；
 * 水合后由 useSyncExternalStore 立即换成存储里的身份。
 */
export function useDemoRole<K extends string>(identity: DemoIdentity<K>): K {
  const subscribe = useCallback((onChange: () => void) => identity.subscribe(() => onChange()), [identity]);
  return useSyncExternalStore(subscribe, identity.current, () => identity.defaultRole);
}

export interface DemoRoleSwitchProps<K extends string> {
  identity: DemoIdentity<K>;
  /** 缺省取 `DEMO_ROLE_SWITCH_LABEL_CATALOG`(按 `locale`),逐键覆盖。 */
  labels?: Partial<DemoRoleSwitchLabels>;
  /** 默认文案语言;不给时跟随 `UiLocaleProvider`,再缺省 zh-CN。 */
  locale?: UiLocale;
  /**
   * 切换后回调(写入身份之后、跳转之前)。默认会重置并跳转,回调里不要再自行跳转,
   * 否则后一次跳转覆盖前一次;宿主清身份快照改用 `onReset`。
   */
  onSwitched?: (key: K) => void;
  /**
   * 换身份 = 换一套权限:默认 true,切换后清数据缓存(不重取)→ `onReset` → `onSwitched` → 跳到 `homeHref`。
   * 陈列页 / 测试等不能离开页面的场景传 false,此时只写入身份并回调 `onSwitched`。
   */
  resetOnSwitch?: boolean;
  /** 清完数据缓存后、跳转前调用(本页切换与跨标签页切换都会调):宿主清自己的身份快照。 */
  onReset?: () => void;
  /** 切换后回到的地址,默认 "/";传 null 则原地整页重载。 */
  homeHref?: string | null;
  /**
   * 默认 `useEasyRouter().navigate`(挂了 `EasyRouterProvider` 走宿主路由,否则 `window.location.assign`)。
   * 宿主的导航与权限若只在整页加载时按身份重建,传 `(href) => window.location.assign(href)`。
   */
  navigate?: (href: string) => void;
  /** 默认 `window.location.reload`;`homeHref` 为 null 与跨标签页切换时使用。 */
  reload?: () => void;
  /** 默认 true:挂跨标签页监听(见 `useCrossTabDemoRole`)。切换器可能被卸载的宿主改在外壳层挂该 hook 并传 false。 */
  crossTab?: boolean;
  /** 紧凑:只显示下拉框(标签仅读屏可见),根节点按内容定宽(上限 96px),放进手机顶栏。默认 false。 */
  compact?: boolean;
  className?: string;
  /** 默认 `demo-role-switch`。 */
  testId?: string;
}

interface ResetTarget {
  onReset?: () => void;
  homeHref?: string | null;
  navigate: (href: string) => void;
  reload?: () => void;
}

/** 本页切换后的重置:清数据缓存(马上要整页离开,不重取)→ 宿主清快照 → 回首页或重载。 */
function resetAfterSwitch({ onReset, homeHref = "/", navigate, reload }: ResetTarget, beforeLeave: () => void): void {
  clearAsyncDataCache({ refetch: false });
  onReset?.();
  beforeLeave();
  if (homeHref === null) (reload ?? (() => window.location.reload()))();
  else navigate(homeHref);
}

/** 切换后的跳转:宿主显式传入的优先,否则走路由层(Provider 的 navigate 或 `window.location.assign`)。 */
function useLeaveNavigate(navigate: ((href: string) => void) | undefined): (href: string) => void {
  const router = useEasyRouter();
  return navigate ?? router.navigate;
}

const ROOT_CLASS = "flex min-w-0 items-center gap-2";
const LABEL_CLASS = "shrink-0 whitespace-nowrap text-caption text-ink-soft";

interface SwitchLayout {
  root: string;
  label: string;
  control: string;
  selectWidth: "full" | "auto";
}

/**
 * 紧凑:按内容定宽(下拉框 + 箭头),上限 max-w-24 = 96px;短身份名不再占满固定 96px,给顶栏品牌腾宽度。
 * shrink-0 不被顶栏挤压(否则只剩箭头看不到当前身份),超过上限时下拉框内截断;标签只留给读屏。
 */
function layoutClasses(compact: boolean): SwitchLayout {
  if (compact) {
    return { root: `${ROOT_CLASS} w-auto max-w-24 shrink-0`, label: "sr-only", control: "min-w-0 max-w-full", selectWidth: "auto" };
  }
  return { root: ROOT_CLASS, label: LABEL_CLASS, control: "min-w-0 max-w-36 flex-1", selectWidth: "full" };
}

/**
 * 「演示身份」切换：原生 `<select>`（沿用 EasyUI Select 外观），键盘、读屏与手机原生选择器开箱即用。
 * 宽度受限并截断，能放进外壳顶栏与 390px 手机宽度（`compact` 更窄）；身份说明作为悬停提示。
 * 默认切换后重置并回首页、跨标签页切换后重载，避免页面停留在旧身份的导航与数据上。
 */
export function DemoRoleSwitch<K extends string>({
  identity,
  labels,
  locale,
  onSwitched,
  resetOnSwitch = true,
  onReset,
  homeHref,
  navigate,
  reload,
  crossTab = true,
  compact = false,
  className = "",
  testId = "demo-role-switch",
}: DemoRoleSwitchProps<K>) {
  const selectId = useId();
  const current = useDemoRole(identity);
  const copy = useDefaultLabels(DEMO_ROLE_SWITCH_LABEL_CATALOG, labels, locale);
  useCrossTabDemoRole(identity, { onReset, reload, enabled: crossTab });
  const leave = useLeaveNavigate(navigate);
  const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = identity.roles.find((role) => role.key === event.target.value)?.key;
    if (next === undefined || next === current) return;
    identity.set(next);
    if (!resetOnSwitch) {
      onSwitched?.(next);
      return;
    }
    resetAfterSwitch({ onReset, homeHref, navigate: leave, reload }, () => onSwitched?.(next));
  };
  const layout = layoutClasses(compact);
  return (
    <div
      className={`${layout.root} ${className}`}
      data-part="demo-role-switch"
      data-test-id={testId}
    >
      <label htmlFor={selectId} className={layout.label} data-part="demo-role-switch-label">
        {copy.label}
      </label>
      <div className={layout.control} data-part="demo-role-switch-control">
        <Select
          id={selectId}
          value={current}
          onChange={onChange}
          width={layout.selectWidth}
          title={identity.info(current).description}
          className="truncate"
          data-part="demo-role-switch-select"
          data-test-id={`${testId}-select`}
        >
          {identity.roles.map((role) => (
            <option key={role.key} value={role.key} title={role.description}>
              {role.label}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
