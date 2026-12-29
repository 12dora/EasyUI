"use client";

import { Fragment, type ReactNode } from "react";
import { UserAvatar } from "../primitives/avatar";
import type { ShellActionsPlacement } from "../shell/AppShell";
import type { EnterpriseUserSummary } from "./models";

/** 三种摆放位置各自的容器 / 触发器 / 弹层类名。topbar 一栏必须与旧版逐字一致。 */
export interface TopbarPlacementStyles {
  root: string;
  languageMenu: string;
  notificationsMenu: string;
  userWrapper: string;
  userTrigger: string;
  userMenu: string;
}

// 弹层外观(圆角、边框、阴影)三处共用;位置部分按摆放方式区分。
const LANGUAGE_MENU_SKIN = "min-w-33 rounded-md border border-hairline bg-paper p-1 shadow-raised focus:outline-none";
const NOTIFICATIONS_MENU_SKIN = "w-75 rounded-md border border-hairline bg-paper p-3 shadow-raised focus:outline-none";
const USER_MENU_SKIN = "min-w-50 rounded-md border border-hairline bg-paper py-1.5 shadow-raised focus:outline-none";
// 侧栏 / 窄轨的弹层要压过主内容区,层级高于顶栏用的 z-30。
const SIDE_POPOVER_RIGHT = "absolute bottom-0 left-[calc(100%+8px)] z-50 origin-bottom-left";

const PLACEMENT_STYLES: Record<ShellActionsPlacement, TopbarPlacementStyles> = {
  topbar: {
    root: "flex min-w-0 shrink-0 items-center gap-2 sm:gap-3",
    languageMenu: "absolute right-0 top-10 z-30 min-w-33 origin-top-right rounded-md border border-hairline bg-paper p-1 shadow-raised focus:outline-none",
    notificationsMenu: "absolute right-0 top-10 z-30 w-75 max-md:fixed max-md:left-auto max-md:right-3 max-md:top-12 max-md:w-[min(300px,calc(100vw-24px))] origin-top-right rounded-md border border-hairline bg-paper p-3 shadow-raised focus:outline-none",
    userWrapper: "relative",
    // < sm 只剩头像:触发器盒子 = 头像(32px),≥ 44px 的触控命中区由 easy-hit 的透明 ::after 补,不再靠盒宽。
    userTrigger: "easy-hit flex h-9 items-center gap-2.5 rounded-md px-1.5 transition-colors hover:bg-ink/[0.04] max-sm:h-8 max-sm:justify-center max-sm:rounded-full max-sm:px-0",
    userMenu: "absolute right-0 top-[calc(100%+6px)] z-30 min-w-50 max-md:fixed max-md:left-auto max-md:right-3 max-md:top-12 max-md:max-w-[calc(100vw-24px)] origin-top-right rounded-md border border-hairline bg-paper py-1.5 shadow-raised focus:outline-none",
  },
  // 侧栏底部一行:用户(占满剩余宽度)+ 铃铛。用户菜单向上弹、左对齐;通知弹到侧栏右侧、底边对齐。
  // 内边距由侧栏的底部区域(px-2 py-2)统一给,这里不再叠一层。
  // 铃铛右缘离侧栏右缘 8px(区域内边距),通知弹层再向右 16px = 离侧栏边缘 8px。
  sidebar: {
    root: "flex w-full min-w-0 items-center gap-1",
    languageMenu: `absolute bottom-[calc(100%+6px)] left-0 z-50 origin-bottom-left ${LANGUAGE_MENU_SKIN}`,
    notificationsMenu: `absolute bottom-0 left-[calc(100%+16px)] z-50 origin-bottom-left ${NOTIFICATIONS_MENU_SKIN}`,
    userWrapper: "relative min-w-0 flex-1",
    userTrigger: "flex h-10 w-full min-w-0 items-center gap-2.5 rounded-md px-1.5 text-left transition-colors hover:bg-ink/[0.04]",
    userMenu: `absolute bottom-[calc(100%+6px)] left-0 z-50 origin-bottom-left ${USER_MENU_SKIN}`,
  },
  // 44px 窄轨:铃铛在上、头像在下,36px 按钮居中;弹层统一弹到窄轨右侧、底边对齐。
  rail: {
    root: "flex w-full flex-col items-center gap-1 py-2",
    languageMenu: `${SIDE_POPOVER_RIGHT} ${LANGUAGE_MENU_SKIN}`,
    notificationsMenu: `${SIDE_POPOVER_RIGHT} ${NOTIFICATIONS_MENU_SKIN}`,
    userWrapper: "relative",
    userTrigger: "flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-ink/[0.04]",
    userMenu: `${SIDE_POPOVER_RIGHT} ${USER_MENU_SKIN}`,
  },
};

export function topbarPlacementStyles(placement: ShellActionsPlacement): TopbarPlacementStyles {
  return PLACEMENT_STYLES[placement];
}

/**
 * 按摆放方式排列三个入口:侧栏里用户在前、铃铛在后;顶栏与窄轨保持 语言 → 铃铛 → 用户。
 * 每段带稳定 key:侧栏 ⇄ 窄轨切换时只是挪位置,用户菜单 / 通知不卸载重挂(状态、订阅都保留)。
 */
export function orderTopbarActions(placement: ShellActionsPlacement, parts: { language: ReactNode; notifications: ReactNode; user: ReactNode }): ReactNode {
  const order: Array<keyof typeof parts> = placement === "sidebar" ? ["language", "user", "notifications"] : ["language", "notifications", "user"];
  return order.map((name) => <Fragment key={name}>{parts[name]}</Fragment>);
}

/** 用户触发器内容。顶栏:姓名/身份在左、头像在右;侧栏:头像在左、姓名/身份在右;窄轨只有头像。`testId` 为外层操作区的。 */
export function UserTriggerContent({ user, placement, testId }: { user: EnterpriseUserSummary; placement: ShellActionsPlacement; testId: string }) {
  const avatar = <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="xs" testId={`${testId}-user-avatar`} />;
  if (placement === "rail") return avatar;
  if (placement === "sidebar") {
    return (
      <>
        {avatar}
        <span className="flex min-w-0 flex-1 flex-col items-start leading-tight" data-part="topbar-user-identity" data-test-id={`${testId}-user-identity`}>
          <span className="block w-full truncate text-body leading-tight font-semibold text-ink" data-test-id={`${testId}-user-name`}>{user.name}</span>
          <span className="block w-full truncate text-caption leading-tight text-ink-faint" data-test-id={`${testId}-user-role`}>{user.identity}</span>
        </span>
      </>
    );
  }
  return (
    <>
      <span className="hidden min-w-0 flex-col items-end leading-tight sm:flex" data-part="topbar-user-identity" data-test-id={`${testId}-user-identity`}>
        <span className="max-w-37.5 truncate text-body leading-tight font-semibold text-ink" data-test-id={`${testId}-user-name`}>{user.name}</span>
        <span className="max-w-37.5 truncate text-caption leading-tight text-ink-faint" data-test-id={`${testId}-user-role`}>{user.identity}</span>
      </span>
      {avatar}
    </>
  );
}
