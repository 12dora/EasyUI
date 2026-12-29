"use client";

/**
 * `@easy-enterprise/ui/testing` — 宿主单元测试(Vitest)用的工具:数据缓存、可控时钟、权限与演示身份复位。
 * 只给测试用,不进根入口;宿主不必再从 `node_modules/@easy-enterprise/ui/src/...` 深引内部文件。
 * 另有 `mount` / `flush` / `cleanup`:挂载与排空 React 更新的统一外壳(DOM 环境),不必每个测试文件自抄 `createRoot` + `act`。
 */
import { useMemo, useState, type ReactNode } from "react";

import { AppClockProvider } from "./clock";
import { APP_TIME_ZONE, createAppClock, SYSTEM_CLOCK, type AppClock, type AppClockOptions } from "./clock-core";
import { clearAsyncDataCache, subscribeAsyncData } from "./data/async-data-cache";
import type { DemoIdentity } from "./demo/identity";
import { PermissionProvider, type PermissionProviderProps } from "./permission/permission";
import { parseDataTime, safeTimeZone } from "./primitives/data-as-of-format";

/** React 挂载 / 排空 / 清理:`mount(node, { wrapper? })`、`flush(turns = 1)`(只走微任务,假时钟下不挂住)、`cleanup()`(放 afterEach)。 */
export { cleanup, flush, mount, type MountedView, type MountOptions } from "./testing-mount";

export {
  ASYNC_DATA_MAX_ENTRIES,
  asyncDataGeneration,
  clearAsyncDataCache,
  dropAsyncData,
  hasAsyncData,
  invalidateAsyncData,
  readAsyncData,
  replaceAsyncData,
  subscribeAsyncData,
  writeAsyncData,
  type AsyncDataEvent,
} from "./data/async-data-cache";

/**
 * 骨架延迟测试开关:不挂 EasyUIProvider 的测试里 `setSkeletonDelayMs(0)` 让 Skeleton / DataRegion 骨架立即出现;
 * `resetSkeletonDelayMs()` 复位。组件显式传的 delayMs 与 SkeletonDelayProvider 仍优先。
 */
export { resetSkeletonDelayMs, setSkeletonDelayMs } from "./primitives/skeleton-delay";

/**
 * SlideOver 入场等待的测试开关:`setSlideOverDeferral(false)`(放在 setup 文件里)让 `deferBody` 正文与打开同帧挂载、
 * `useSlideOverEntered()` 打开即为 true、`onEntered` 在挂载后立即调用,用例保持同步;`resetSlideOverDeferral()` 复位。
 */
export { resetSlideOverDeferral, setSlideOverDeferral } from "./primitives/slide-over-entered";

/** 清空数据缓存(= `clearAsyncDataCache`;测试间复位传 `{ refetch: false }`)。 */
export const clearDataCache = clearAsyncDataCache;
/** 订阅数据缓存事件(= `subscribeAsyncData`),断言「换人时清了缓存」等。 */
export const subscribeDataCache = subscribeAsyncData;

export interface FakeClockOptions extends Omit<AppClockOptions, "now"> {
  /** 假时间的起点(Date / 毫秒 / 串);串的解析与 anchor 相同:带偏移按绝对时刻,无偏移按 timeZone。默认创建时的真实时间。 */
  at?: Date | number | string;
}

/** 可手动拨动的应用时钟:`now()` 只在 `advance` / `set` 时变化,不随真实时间流逝。 */
export interface FakeClock extends AppClock {
  /** 前进 ms 毫秒(负数后退)。 */
  advance(ms: number): void;
  /** 拨到指定时刻。 */
  set(at: Date | number | string): void;
}

/** 串与 createAppClock 的 anchor 同一解析(parseDataTime),不受运行测试机器的本地时区影响。 */
function toMs(at: Date | number | string, timeZone: string): number {
  const ms = typeof at === "string" ? (parseDataTime(at, timeZone)?.getTime() ?? Number.NaN) : new Date(at).getTime();
  if (Number.isNaN(ms)) throw new RangeError(`Invalid fake clock time: ${String(at)}`);
  return ms;
}

/**
 * 创建假时钟:真实时间来源换成手动拨动的指针,其余(timeZone / fixedDate / anchor)与 `createAppClock` 相同。
 * 给了 anchor 时,`now()` = anchor + 自创建以来 `advance` 的总量。
 */
export function createFakeClock(options: FakeClockOptions = {}): FakeClock {
  const { at, ...clockOptions } = options;
  const timeZone = safeTimeZone(clockOptions.timeZone ?? APP_TIME_ZONE);
  let current = at === undefined ? Date.now() : toMs(at, timeZone);
  const clock = createAppClock({ ...clockOptions, now: () => new Date(current) });
  return {
    ...clock,
    advance(ms: number) {
      current += ms;
    },
    set(next: Date | number | string) {
      current = toMs(next, timeZone);
    },
  };
}

export type FakeClockProviderProps = FakeClockOptions & {
  /** 自带真实时间来源(如配合 `vi.setSystemTime`);给了就按 `createAppClock` 建,不再是手动拨动的假时钟。 */
  now?: AppClockOptions["now"];
  /** 直接给时钟时忽略其余选项(要在测试里 `advance` 就先 `createFakeClock` 再传进来)。 */
  clock?: AppClock;
  children: ReactNode;
};

function buildClock({ now, ...options }: Omit<FakeClockProviderProps, "clock" | "children">): AppClock {
  return now ? createAppClock({ ...options, now }) : createFakeClock(options);
}

/** 用假时钟包住子树;首帧按选项建一次,之后不随重渲染重建(要换时钟请传 `clock`)。 */
export function FakeClockProvider({ clock, children, ...options }: FakeClockProviderProps) {
  const [own] = useState(() => (clock ? null : buildClock(options)));
  // 首帧给了 clock、之后又撤掉时回落系统时钟
  const value = clock ?? own ?? SYSTEM_CLOCK;
  return <AppClockProvider clock={value}>{children}</AppClockProvider>;
}

const ALLOW_ALL = (): boolean => true;

export type PermissionTestProviderProps = Omit<PermissionProviderProps, "has"> & {
  /** 权限判定;默认全部允许。与 `granted` 同时给时以 `has` 为准。 */
  has?: (code: string) => boolean;
  /** 只拥有这些权限码(其余一律拒绝)。 */
  granted?: readonly string[];
};

/** granted 的内容键:数组字面量每次渲染都是新引用,按排序后的内容比较,内容不变就不让消费者重渲染。 */
function grantedKeyOf(granted: readonly string[] | undefined): string | null {
  return granted ? JSON.stringify([...granted].sort()) : null;
}

function hasFromKey(key: string | null): (code: string) => boolean {
  if (key === null) return ALLOW_ALL;
  const codes = new Set(JSON.parse(key) as string[]);
  return (code) => codes.has(code);
}

/** 测试用权限上下文:默认全部允许;`granted={["order.edit"]}` 只放行列出的权限码。其余属性原样传给 PermissionProvider。 */
export function PermissionTestProvider({ has, granted, children, ...rest }: PermissionTestProviderProps) {
  const grantedKey = grantedKeyOf(granted);
  const fromGranted = useMemo(() => hasFromKey(grantedKey), [grantedKey]);
  const value = has ?? fromGranted;
  return (
    <PermissionProvider {...rest} has={value}>
      {children}
    </PermissionProvider>
  );
}

/** 演示身份复位到默认身份(清存储与内存值),放在 `afterEach` 里。 */
export function resetDemoIdentity<K extends string>(identity: DemoIdentity<K>): void {
  identity.reset();
}
