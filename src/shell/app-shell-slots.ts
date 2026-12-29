import { useMemo, type ComponentType, type CSSProperties } from "react";
import { MobileNav, type MobileNavProps } from "./MobileNav";
import { Sidebar, type SidebarProps } from "./Sidebar";
import { Topbar, type TopbarProps } from "./Topbar";
import type { AppShellNav } from "./AppShell";

/**
 * AppShell 内部部件的替换槽。宿主可以包一层再交回内置组件(加埋点、改外观),
 * 测试里也可以换成桩组件 —— 不必再 `vi.mock` EasyUI 的内部文件路径。
 * 替换组件收到的 props 与内置组件完全相同。
 */
export interface AppShellComponents {
  Sidebar?: ComponentType<SidebarProps>;
  Topbar?: ComponentType<TopbarProps>;
  MobileNav?: ComponentType<MobileNavProps>;
}

export interface ResolvedShellComponents {
  Sidebar: ComponentType<SidebarProps>;
  Topbar: ComponentType<TopbarProps>;
  MobileNav: ComponentType<MobileNavProps>;
}

const BUILTIN_SHELL_COMPONENTS: ResolvedShellComponents = { Sidebar, Topbar, MobileNav };

/** 没给的槽回落到内置组件;一个都没换时返回同一个模块级对象。 */
export function resolveShellComponents(components: AppShellComponents | undefined): ResolvedShellComponents {
  if (!components?.Sidebar && !components?.Topbar && !components?.MobileNav) return BUILTIN_SHELL_COMPONENTS;
  return {
    Sidebar: components.Sidebar ?? Sidebar,
    Topbar: components.Topbar ?? Topbar,
    MobileNav: components.MobileNav ?? MobileNav,
  };
}

/**
 * 解析后的部件按三个槽各自的身份缓存:宿主每次渲染传一个新的 `components` 字面量,
 * 只要里面的组件没换,外壳部件的 memo 就不失效。
 */
export function useShellComponents(components: AppShellComponents | undefined): ResolvedShellComponents {
  const sidebar = components?.Sidebar;
  const topbar = components?.Topbar;
  const mobileNav = components?.MobileNav;
  return useMemo(
    () => resolveShellComponents({ Sidebar: sidebar, Topbar: topbar, MobileNav: mobileNav }),
    [sidebar, topbar, mobileNav],
  );
}

/**
 * 外壳部件读的全部 nav 字段。按字段名逐个取值比较(不靠可枚举键:nav 可能是带 getter 的类实例);
 * `Record<keyof AppShellNav, true>` 让 AppShellNav 加字段时这里编译不过,比较键不会漏。
 */
const NAV_FIELDS = Object.keys({
  model: true,
  openPanelId: true,
  onOpenPanel: true,
  onBack: true,
  renderLink: true,
  pathKey: true,
  mainViewTestId: true,
} satisfies Record<keyof AppShellNav, true>) as (keyof AppShellNav)[];

/**
 * 外壳部件(侧栏 / 手机顶栏)的 memo 比较:`nav` 按字段比(宿主常每次渲染拼一个新的 nav 对象,
 * 字段值不变就算不变),其余 props 逐个按身份比。键集合不同一律算变化。
 */
export function shellChromePropsEqual<P extends { nav: AppShellNav }>(prev: Readonly<P>, next: Readonly<P>): boolean {
  return navEqual(prev.nav, next.nav) && shallowEqual({ ...prev, nav: null }, { ...next, nav: null });
}

function navEqual(a: AppShellNav, b: AppShellNav): boolean {
  return NAV_FIELDS.every((field) => Object.is(a[field], b[field]));
}

function shallowEqual(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && Object.is(left[key], right[key]));
}

/** theme.css 读这个变量决定侧栏展开态页脚的行数(每行 2.5rem)。 */
export const SIDEBAR_FOOTER_ROWS_VAR = "--easy-sidebar-footer-rows";

/** 页脚多于一行时才写变量;一行是默认值,不给根节点多挂样式。 */
export function sidebarFooterRowsStyle(rows: number | undefined): CSSProperties | undefined {
  if (!rows || rows <= 1) return undefined;
  return { [SIDEBAR_FOOTER_ROWS_VAR]: String(Math.floor(rows)) } as CSSProperties;
}
