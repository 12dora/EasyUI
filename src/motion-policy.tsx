"use client";

/**
 * EasyUI — 动效策略(默认正确、可覆盖、从不强制)
 *
 * 原则:结构性组件内置合适的动效;每个内置动效都接受 `motion` 属性;`<MotionPolicy>` 设整体策略;
 * 「减少动态」(prefers-reduced-motion)永远优先;组件不依赖动效才能工作。只动 transform / opacity。
 *
 * 解析顺序(高 → 低):
 * 1. 系统 prefers-reduced-motion → `null`(无动效)。
 * 2. 组件 `motion` 属性:
 *    - 级别名 "default" / "subtle" / "none",或 `registerMotionPreset` 注册过的名字;
 *    - 未注册的字符串名 → 回退到最近的 `<MotionPolicy>` 级别(不报错,避免拼错名字直接丢动效);
 *    - 部分 `MotionSpec` 对象 → 合并到「最近 Provider 级别」解析出的规格之上(Provider 为 none 时仍为 null)。
 * 3. 最近的 `<MotionPolicy level>`(可嵌套,内层优先;Provider 的级别名未注册时按 "default")。
 * 4. 默认 "default"。
 *
 * 逃生口:`motion="none"`;`<MotionPolicy level="none">`(打印 / 考试 / 大屏);`level="subtle"`(H5 / 钉钉低端机);
 * 自定义:`registerMotionPreset("brand", table)` 后用 `motion="brand"` / `level="brand"`。
 */
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";

import { DURATION, EASE_OUT_PAPER, EASE_POP, EASE_PRESS, type CubicBezier } from "./motion";
// 副作用:安装 Animation.cancel 的 AbortError 补丁(幂等、不带 motion)。每个动效消费者都经过本文件,运行时懒加载后补丁也在。
import "./motion-abort";
import { MOTION_DOM_ATTRIBUTE, MOTION_DOM_LEVELS, type MotionDomLevel, readDocumentLevel } from "./motion-dom-level";
import { usePrefersReducedMotion } from "./primitives/use-prefers-reduced-motion";

export type MotionLevel = "default" | "subtle" | "none";
export type MotionCategory = "enter" | "exit" | "state" | "feedback" | "navigation";

export interface MotionSpec {
  /** 秒。 */
  duration: number;
  ease: CubicBezier;
  /** 像素;进入 / 退出时的 translateY 位移。 */
  distance: number;
  /** 毫秒;列表每一项的错峰间隔。 */
  stagger: number;
  /** 参与错峰的最大项数,之后的项与最后一项同时出现。 */
  staggerMax: number;
}

export type MotionPresetTable = Record<MotionCategory, MotionSpec>;

/** 每个组件的覆盖:级别、已注册预设名,或叠加在已解析规格之上的部分规格。 */
export type MotionProp = MotionLevel | (string & {}) | Partial<MotionSpec>;

const CATEGORIES: readonly MotionCategory[] = ["enter", "exit", "state", "feedback", "navigation"];
/** 减弱档的时长系数(唯一的新字面量);motion-levels.css 的 subtle 档按同一系数缩放 --duration-*。 */
export const MOTION_SUBTLE_FACTOR = 0.6;
const SUBTLE_FACTOR = MOTION_SUBTLE_FACTOR;

function spec(duration: number, ease: CubicBezier, distance: number, stagger = 0, staggerMax = 0): MotionSpec {
  return { duration, ease, distance, stagger, staggerMax };
}

const DEFAULT_TABLE: MotionPresetTable = {
  enter: spec(DURATION.page, EASE_OUT_PAPER, 8, 40, 8),
  exit: spec(DURATION.base, EASE_PRESS, 4),
  state: spec(DURATION.fast, EASE_OUT_PAPER, 0),
  feedback: spec(DURATION.fast, EASE_POP, 0),
  navigation: spec(DURATION.base, EASE_OUT_PAPER, 0),
};

/** 由默认档派生:时长 ×0.6、位移与错峰减半。 */
function deriveSubtle(base: MotionPresetTable): MotionPresetTable {
  const out = {} as MotionPresetTable;
  for (const category of CATEGORIES) {
    const s = base[category];
    out[category] = {
      duration: Math.round(s.duration * SUBTLE_FACTOR * 1000) / 1000,
      ease: s.ease,
      distance: Math.round(s.distance / 2),
      stagger: Math.round(s.stagger / 2),
      staggerMax: Math.round(s.staggerMax / 2),
    };
  }
  return out;
}

export const MOTION_PRESETS: { default: MotionPresetTable; subtle: MotionPresetTable } = {
  default: DEFAULT_TABLE,
  subtle: deriveSubtle(DEFAULT_TABLE),
};

const RESERVED = new Set<string>(MOTION_DOM_LEVELS);
const customPresets = new Map<string, MotionPresetTable>();

function assertCompleteTable(name: string, table: MotionPresetTable): void {
  for (const category of CATEGORIES) {
    const s = table?.[category] as Partial<MotionSpec> | undefined;
    const ok =
      !!s &&
      Array.isArray(s.ease) &&
      s.ease.length === 4 &&
      [s.duration, s.distance, s.stagger, s.staggerMax].every((n) => typeof n === "number" && Number.isFinite(n));
    if (!ok) throw new Error(`motion preset "${name}": category "${category}" is missing or incomplete`);
  }
}

/**
 * 注册自定义命名级别。保留名 default / subtle / none 不可覆盖;同名重复注册后者生效;
 * 五个类别(enter / exit / state / feedback / navigation)必须齐全,否则抛出明确错误。
 *
 * 请在模块顶层注册,且该模块在服务端与客户端都会被导入 —— 否则 SSR 与水合时的预设表不一致。
 * 未注册的名字不会报错,而是回退到最近 `<MotionPolicy>` 的级别。
 */
export function registerMotionPreset(name: string, table: MotionPresetTable): void {
  if (RESERVED.has(name)) throw new Error(`motion preset name "${name}" is reserved`);
  assertCompleteTable(name, table);
  customPresets.set(name, table);
}

function lookupTable(name: string): MotionPresetTable | undefined {
  if (name === "default" || name === "subtle") return MOTION_PRESETS[name];
  return customPresets.get(name);
}

/** Provider 级别 → 预设表;none 为 null,未注册的名字按 default。 */
function tableForLevel(level: string): MotionPresetTable | null {
  if (level === "none") return null;
  return lookupTable(level) ?? MOTION_PRESETS.default;
}

/**
 * 纯函数版解析(不含 reduced-motion;钩子在外层先判)。null = 不带动效。
 */
export function resolveMotionSpec(category: MotionCategory, level: string, prop?: MotionProp): MotionSpec | null {
  if (typeof prop === "string") {
    if (prop === "none") return null;
    const named = lookupTable(prop);
    if (named) return named[category];
    return tableForLevel(level)?.[category] ?? null;
  }
  const base = tableForLevel(level)?.[category];
  if (!base) return null;
  return prop ? { ...base, ...prop } : base;
}

const MotionLevelContext = createContext<string>("default");
/** 是否已处在某个 MotionPolicy 之内:只有最外层把档位镜像到 <html>。 */
const PolicyNestedContext = createContext(false);

/**
 * DOM 上的档位标记(`data-easy-motion`),供 motion-levels.css 读取:none 关掉一切 CSS 动画 / 过渡,
 * subtle 把 --duration-* 缩到 ×0.6。自定义预设名在 CSS 里按 default 处理(CSS 不认识 JS 预设表)。
 */
export { MOTION_DOM_ATTRIBUTE, type MotionDomLevel };

/** 级别 + 组件 motion 属性 → DOM 档位;解析规则与 resolveMotionSpec 一致(未注册的名字回退到级别)。 */
export function motionDomLevel(level: string, prop?: MotionProp): MotionDomLevel {
  const named = typeof prop === "string" && (prop === "none" || lookupTable(prop) !== undefined) ? prop : level;
  if (named === "none") return "none";
  return named === "subtle" ? "subtle" : "default";
}

// <html> 上的镜像:portal(Dialog / Toast / 抽屉)渲染在 body 下、不在包裹节点里,靠它拿到档位。
// 多个并列的最外层 Policy 以最后挂载者为准;全部卸载后恢复宿主原先写在 <html> 上的值(可能为空)。
const documentEntries: Array<{ level: MotionDomLevel }> = [];
let documentInitial: string | null = null;
const documentListeners = new Set<() => void>();

function syncDocumentLevel(): void {
  const root = document.documentElement;
  const top = documentEntries[documentEntries.length - 1];
  const value = top ? top.level : documentInitial;
  if (value === null) root.removeAttribute(MOTION_DOM_ATTRIBUTE);
  else root.setAttribute(MOTION_DOM_ATTRIBUTE, value);
  for (const listener of documentListeners) listener();
}

function subscribeDocumentLevel(listener: () => void): () => void {
  documentListeners.add(listener);
  return () => documentListeners.delete(listener);
}

const serverDocumentLevel = (): MotionDomLevel | null => null;

/**
 * `<html data-easy-motion>` 镜像的订阅钩子(服务端 / 未写时 null)。给处在「最外层 Policy 之上」的
 * 全局配置用 —— 例如 EasyAntdConfig:宿主通常把外壳(自带 MotionPolicy)嵌在 antd Provider 里,
 * Provider 读不到下层 context,只能跟随镜像,否则 CSS 已关动效而 antd 仍在等 animationend。
 */
export function useDocumentMotionLevel(): MotionDomLevel | null {
  return useSyncExternalStore(subscribeDocumentLevel, readDocumentLevel, serverDocumentLevel);
}

const LEVEL_STRENGTH: Record<MotionDomLevel, number> = { default: 0, subtle: 1, none: 2 };

/** context 级别与 `<html>` 镜像取更「安静」的一方(none > subtle > 其余);镜像为 null 时原样返回 context 级别。 */
export function quieterMotionLevel(contextLevel: string, documentLevel: MotionDomLevel | null): string {
  if (!documentLevel) return contextLevel;
  return LEVEL_STRENGTH[documentLevel] > LEVEL_STRENGTH[motionDomLevel(contextLevel)] ? documentLevel : contextLevel;
}

function useMirrorDocumentLevel(enabled: boolean, level: MotionDomLevel): void {
  // layout effect:首帧绘制前写好,避免 portal 浮层先按旧档位播一帧。
  useLayoutEffect(() => {
    if (!enabled) return;
    if (documentEntries.length === 0) documentInitial = document.documentElement.getAttribute(MOTION_DOM_ATTRIBUTE);
    const entry = { level };
    documentEntries.push(entry);
    syncDocumentLevel();
    return () => {
      const index = documentEntries.indexOf(entry);
      if (index >= 0) documentEntries.splice(index, 1);
      syncDocumentLevel();
    };
  }, [enabled, level]);
}

const CONTENTS_STYLE: CSSProperties = { display: "contents" };

export interface MotionPolicyProps {
  level?: MotionLevel | (string & {});
  /**
   * 默认 true:最外层 Policy 把档位镜像到 `<html data-easy-motion>`,body 下的 portal 浮层也遵守。
   * 局部演示 / 嵌在别的应用里时传 false,只作用于本子树。
   */
  mirrorToDocument?: boolean;
  /**
   * 默认 true:渲染一个 `display: contents` 的 `<div data-easy-motion>` 包裹,子树里的 CSS 动效按档位走。
   * 放在 `<tbody>` / `<ul>` 等不允许 div 的位置时传 false(此时只有 JS 动效与 <html> 镜像生效)。
   */
  wrapper?: boolean;
  children: ReactNode;
}

/** 动效策略 Provider:可嵌套,内层优先;省略 level 时沿用外层。 */
export function MotionPolicy({ level, mirrorToDocument = true, wrapper = true, children }: MotionPolicyProps) {
  const inherited = useContext(MotionLevelContext);
  const nested = useContext(PolicyNestedContext);
  const effective = level ?? inherited;
  const domLevel = motionDomLevel(effective);
  useMirrorDocumentLevel(!nested && mirrorToDocument, domLevel);
  // JS 动效(侧栏面板、导航选中条)在异步的 `motion-runtime` 里,自己按本档位包 `MotionConfig`
  // (level="none" 一律关闭,否则跟随系统减少动态);本文件不引 motion/react,核心入口不带 motion。
  // 宿主因此不必为此直接引入 motion 库(门禁 easy-ui/no-direct-motion-import)。
  const content = wrapper ? (
    <div data-easy-motion={domLevel} data-part="motion-policy" style={CONTENTS_STYLE}>
      {children}
    </div>
  ) : (
    children
  );
  return (
    <MotionLevelContext.Provider value={effective}>
      <PolicyNestedContext.Provider value>
        {content}
      </PolicyNestedContext.Provider>
    </MotionLevelContext.Provider>
  );
}

/** 当前 Provider 级别,默认 "default"。 */
export function useMotionLevel(): string {
  return useContext(MotionLevelContext);
}

/** 是否处在某个 `<MotionPolicy>` 之内(不在时,浮层跟随 `<html data-easy-motion>` 镜像)。 */
export function useInsideMotionPolicy(): boolean {
  return useContext(PolicyNestedContext);
}

/** 当前子树(含组件 motion 属性)的 DOM 档位;portal 浮层把它写在自己的根节点上。 */
export function useMotionDomLevel(prop?: MotionProp): MotionDomLevel {
  return motionDomLevel(useMotionLevel(), prop);
}

/** 解析某类动效的最终规格;null = 不带动效渲染(级别 none 或系统减少动态)。 */
export function useMotion(category: MotionCategory, prop?: MotionProp): MotionSpec | null {
  const level = useMotionLevel();
  const reduced = usePrefersReducedMotion();
  return useMemo(() => (reduced ? null : resolveMotionSpec(category, level, prop)), [reduced, category, level, prop]);
}

/** 子树里的挂载是否还算「首次出现」;`MotionEntryScope entry={false}` 之下恒为 false。 */
const EntryScopeContext = createContext(true);

/**
 * 改写子树的「是否首次出现」:内容整体重挂(切换视图、失败后重试)但对用户不是新内容时传 `entry={false}`,
 * 子树里所有 `useEntryOnce` 的组件(StatGrid、CardGrid 错峰等)都不播入场。只能关、不能强开:外层已关时内层 `true` 无效。
 */
export function MotionEntryScope({ entry, children }: { entry: boolean; children: ReactNode }) {
  const outer = useContext(EntryScopeContext);
  return <EntryScopeContext.Provider value={outer && entry}>{children}</EntryScopeContext.Provider>;
}

/**
 * 仅在调用组件实例首次提交挂载时为 true;之后的渲染(数据刷新 / 重新取数)恒为 false,
 * 所以「刷新不重播入场动画」。标志在首次提交后的 effect 里翻转,StrictMode 的重复渲染
 * 与 effect 双调用都不影响首帧读到 true。在 `MotionEntryScope entry={false}` 之下恒为 false。
 */
export function useEntryOnce(): boolean {
  const allowed = useContext(EntryScopeContext);
  const first = useRef(true);
  const value = first.current;
  useEffect(() => {
    first.current = false;
  }, []);
  return allowed && value;
}

/** 规格 → CSS 自定义属性(配合 `.easy-motion-enter` / `.easy-motion-fade`);null 返回空对象。 */
export function motionStyle(motion: MotionSpec | null): CSSProperties {
  if (!motion) return {};
  return {
    "--easy-motion-duration": `${motion.duration}s`,
    "--easy-motion-distance": `${motion.distance}px`,
    "--easy-motion-ease": `cubic-bezier(${motion.ease.join(", ")})`,
  } as CSSProperties;
}

/** 第 index 项的错峰延迟(毫秒):超过 staggerMax 的项与最后一个参与错峰的项同时出现。 */
export function motionDelayMs(motion: MotionSpec | null, index: number): number {
  if (!motion || motion.stagger <= 0) return 0;
  return Math.min(Math.max(index, 0), motion.staggerMax) * motion.stagger;
}
