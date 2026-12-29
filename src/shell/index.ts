/**
 * EasyUI shell — the reusable app frame: collapsible drill-down sidebar
 * (desktop), phone topbar + drawer nav, and the AppShell composition. All data-driven + router
 * agnostic (see nav-model.ts + the `renderLink` render-prop).
 *
 * 导航即时反馈见 nav-intent.ts(useNavIntent:路由提交前先把标记挪过去)、
 * nav-intent-context.tsx(NavIntentProvider:链接点击意图 / 预取钩子)与
 * NavigationProgress.tsx(内容列顶边的延迟进度条)。
 * 侧栏收起状态见 sidebar-state.ts;内容按工作区(`<main>`)宽度自适应见 workspace.ts。
 */

export {
  AppShell,
  APP_SHELL_MAIN_PADDING,
  APP_SHELL_MAIN_PADDING_TOP_PX,
  APP_SHELL_MAIN_PADDING_TOP_VAR,
  APP_SHELL_MAIN_PADDING_X_VAR,
  APP_SHELL_MAIN_PADDING_BOTTOM_VAR,
  type AppShellProps,
  type AppShellLabels,
  type AppShellNav,
  type ShellActionsPlacement,
  type AppShellComponents,
} from "./AppShell";
export { Topbar, type TopbarProps } from "./Topbar";
export { Sidebar, type SidebarProps, type SidebarFooterVariant } from "./Sidebar";
export {
  SIDEBAR_WIDTH,
  SIDEBAR_RAIL_WIDTH,
  SIDEBAR_NARROW_QUERY,
  SIDEBAR_STORAGE_KEY,
  useSidebarState,
  useSidebarShortcut,
  sidebarShortcutHint,
  type SidebarMode,
  type SidebarState,
} from "./sidebar-state";
export {
  WORKSPACE_CLASS,
  useWorkspaceObserver,
  useInsideWorkspaceOwner,
  WorkspaceOwnerScope,
  useWorkspaceWidth,
  useWorkspaceAtLeast,
  notifyWorkspaceResized,
  type WorkspaceBreakpoint,
} from "./workspace";
export { MobileNav, type MobileNavProps } from "./MobileNav";
export {
  useNavIntent,
  intentPathOf,
  NAV_INTENT_TIMEOUT_MS,
  type NavIntent,
  type NavIntentOptions,
  type NavIntentStuckFallback,
} from "./nav-intent";
export {
  NavIntentProvider,
  useNavIntentChannel,
  navIntentTarget,
  type NavIntentHandlers,
  type NavIntentProviderProps,
  type NavIntentChannel,
  type NavIntentTarget,
  type NavPrefetchHandlers,
  type NavPrefetchSource,
} from "./nav-intent-context";
export { NavIntentLink, type NavIntentLinkProps } from "./nav-intent-link";
export {
  NavigationProgress,
  NAV_PROGRESS_DELAY_MS,
  type NavigationProgressProps,
} from "./NavigationProgress";
export {
  activeNavLabel,
  findNavPanel,
  navPanelLinks,
  navModelHasIcons,
  navNodeEntry,
  type NavLink,
  type NavPanel,
  type NavPanelGroup,
  type NavNode,
  type NavGroup,
  type NavModel,
  type RenderNavLink,
} from "./nav-model";
export { APP_SHELL_LABEL_CATALOG } from "./app-shell-labels";
export type { AppShellContentTransition } from "./app-shell-content";
export { defaultRenderNavLink } from "./nav-parts";
