"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useEscapeCapture } from "../primitives/escape-capture";
import { PopoverSurface } from "../primitives/popover-surface";
import { renderRouterLink } from "../router";
import { Icon } from "../icons/icon";
import { useIsPhone } from "../primitives/use-media-query";
import type { ShellActionsPlacement } from "../shell/AppShell";
import type {
  EnterpriseLinkRenderer,
  EnterpriseLocale,
  EnterpriseLocaleOption,
  EnterpriseShellLabels,
  EnterpriseUserSummary,
} from "./models";
import { useTopbarMenuFocus } from "./topbar-menu-focus";
import { NotificationsAction, type EnterpriseTopbarNotifications } from "./topbar-notifications";

export type { EnterpriseTopbarNotifications } from "./topbar-notifications";
import { orderTopbarActions, type TopbarPlacementStyles, topbarPlacementStyles, UserTriggerContent } from "./topbar-actions-parts";

type OpenMenu = "language" | "notifications" | "user" | null;

const defaultRenderLink: EnterpriseLinkRenderer = (args) => renderRouterLink(args);

/** 宿主没传 renderLink 时走 RouterLink(EasyRouterProvider 的 Link,没挂时原生 <a>)。 */
function linkRendererOf(renderLink: EnterpriseLinkRenderer | undefined): EnterpriseLinkRenderer {
  return renderLink ?? defaultRenderLink;
}

/** 用户菜单里的额外链接(排在「安全设置」/ 退出之前);文案由宿主给。 */
export interface EnterpriseMenuLink {
  href: string;
  label: string;
  /** 缺省 `${testId}-user-menu-link-<序号>`(`testId` 为 `EnterpriseTopbarActions` 的)。 */
  testId?: string;
}

export interface EnterpriseTopbarActionsProps {
  /** Route identity; changing it closes any open popover. */
  pathKey?: string;
  locale: EnterpriseLocale;
  localeOptions: readonly EnterpriseLocaleOption[];
  onLocaleChange: (locale: EnterpriseLocale) => void;
  labels: EnterpriseShellLabels;
  /** 铃铛;弹层是对话框(含可选 `loadMore` 分页),用户 / 语言弹层是菜单。 */
  notifications?: EnterpriseTopbarNotifications;
  user?: EnterpriseUserSummary;
  securityHref?: string;
  /** 用户菜单的额外入口,与安全设置链接同款,经 `renderLink` 渲染;缺省没有。 */
  menuLinks?: readonly EnterpriseMenuLink[];
  /** 链接渲染覆盖;缺省 `RouterLink`(EasyRouterProvider 的 Link,没挂时原生 `<a>`)。 */
  renderLink?: EnterpriseLinkRenderer;
  onLogout?: () => void | Promise<void>;
  /** 摆放位置:手机顶栏 "topbar"(默认);桌面侧栏底部 "sidebar";收起后的窄轨 "rail"。 */
  placement?: ShellActionsPlacement;
  /** 缺省 `admin-topbar-actions`;子部件为 `${testId}-language-switcher` / `${testId}-notifications…` / `${testId}-user…` 等。 */
  testId?: string;
}

/** Router/API-independent topbar actions shared by all enterprise apps. */
export function EnterpriseTopbarActions(props: EnterpriseTopbarActionsProps) {
  const placement = props.placement ?? "topbar";
  const testId = props.testId ?? "admin-topbar-actions";
  const styles = topbarPlacementStyles(placement);
  const { open, setOpen, toggleMenu, rootRef } = useActionsMenuState(props.pathKey, placement);
  const { loggingOut, logout } = useLogout(props.onLogout, () => setOpen(null));

  // 与表格切卡片共用同一个断点 hook(SSR / 首帧快照为桌面形态,hydration 后才切)。
  const isPhone = useIsPhone();
  // 手机上语言项并入用户菜单(见 UserAction),顶栏只留铃铛 + 头像;桌面顶栏保持三个独立入口。
  // 侧栏 / 窄轨(只在桌面出现)一律并入用户菜单。
  // 没有 user 时用户菜单根本不渲染,这时必须留着独立入口,否则语言切换无处可去。
  const localeInUserMenu = (placement !== "topbar" || isPhone) && Boolean(props.user);
  const localeSwitch: LocaleSwitch = {
    locale: props.locale,
    localeOptions: props.localeOptions,
    onLocaleChange: (nextLocale) => { setOpen(null); props.onLocaleChange(nextLocale); },
  };
  const notifications = props.notifications;

  return (
    <div ref={rootRef} className={styles.root} data-placement={placement} data-test-id={testId}>
      {orderTopbarActions(placement, {
        language: localeInUserMenu ? null : (
          <LanguageAction {...localeSwitch} labels={props.labels} menuClassName={styles.languageMenu} open={open === "language"} toggle={() => toggleMenu("language")} testId={testId} />
        ),
        notifications: notifications ? (
          <NotificationsAction
            {...notifications}
            labels={props.labels}
            locale={props.locale}
            renderLink={linkRendererOf(props.renderLink)}
            menuClassName={styles.notificationsMenu}
            open={open === "notifications"}
            testId={testId}
            toggle={() => { if (toggleMenu("notifications")) notifications.onOpen?.(); }}
          />
        ) : null,
        user: props.user ? (
          <UserAction
            user={props.user}
            labels={props.labels}
            placement={placement}
            styles={styles}
            securityHref={props.securityHref}
            menuLinks={props.menuLinks}
            renderLink={linkRendererOf(props.renderLink)}
            open={open === "user"}
            toggle={() => toggleMenu("user")}
            loggingOut={loggingOut}
            onLogout={props.onLogout ? logout : undefined}
            localeSwitch={localeInUserMenu ? localeSwitch : undefined}
            testId={testId}
          />
        ) : null,
      })}
    </div>
  );
}

/**
 * 同一时刻只开一个弹层:点外面 / Esc / 路由变化 / 摆放位置变化都收起。toggleMenu 返回切换后是否为打开。
 * 侧栏收起 / 展开时组件实例保留(宿主状态不丢),但弹层的锚点和方向变了,开着的弹层必须收起。
 */
function useActionsMenuState(pathKey: string | undefined, placement: ShellActionsPlacement) {
  const [open, setOpen] = useState<OpenMenu>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Esc 走全库层栈(弹层开着时先收弹层)。
  useEscapeCapture(open !== null, () => setOpen(null));

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return;
      setOpen(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useEffect(() => setOpen(null), [pathKey, placement]);

  function toggleMenu(menu: Exclude<OpenMenu, null>): boolean {
    const next = open !== menu;
    setOpen(next ? menu : null);
    return next;
  }

  return { open, setOpen, toggleMenu, rootRef };
}

function useLogout(onLogout: (() => void | Promise<void>) | undefined, onDone: () => void) {
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (!onLogout || loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
      onDone();
    } finally {
      setLoggingOut(false);
    }
  }

  return { loggingOut, logout };
}

/** 语言切换的三件套。桌面顶栏挂在独立按钮上,手机与侧栏/窄轨挂进用户菜单。 */
interface LocaleSwitch {
  locale: EnterpriseLocale;
  localeOptions: readonly EnterpriseLocaleOption[];
  onLocaleChange: (locale: EnterpriseLocale) => void;
}

/** 语言选项行。两处入口共用同一份标记与 test id,只有外框内边距不同。 */
function LocaleOptions({ locale, localeOptions, onLocaleChange, rowClassName, testId }: LocaleSwitch & { rowClassName: string; testId: string }) {
  return (
    <>
      {localeOptions.map((option) => {
        const active = locale === option.code;
        return (
          <button key={option.code} type="button" role="menuitemradio" aria-checked={active} onClick={() => onLocaleChange(option.code)} className={`flex w-full items-center justify-between text-left text-body transition-colors ${rowClassName} ${active ? "bg-action-soft font-medium text-action-ink" : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink"}`} data-test-id={`${testId}-language-option-${option.code}`}>
            <span>{option.label}</span>{active ? <span className="h-1.5 w-1.5 rounded-full bg-action" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </>
  );
}

function LanguageAction({ locale, localeOptions, onLocaleChange, labels, menuClassName, open, toggle, testId }: LocaleSwitch & { labels: EnterpriseShellLabels; menuClassName: string; open: boolean; toggle: () => void; testId: string }) {
  const menu = useTopbarMenuFocus(open);
  return (
    <div className="relative" data-test-id={`${testId}-language-switcher`}>
      <button ref={menu.triggerRef} type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={labels.switchLanguage} title={labels.switchLanguage} className="flex h-9 w-9 items-center justify-center text-ink-soft transition-colors hover:text-ink">
        <GlobeIcon />
      </button>
      {/* PopoverSurface is CSS-enter only — no motion/react on the public shell path. */}
      {open ? (
        <PopoverSurface ref={menu.menuRef} role="menu" aria-label={labels.switchLanguage} tabIndex={-1} onKeyDown={menu.onKeyDown} className={menuClassName} data-animation="topbar-popover" data-test-id={`${testId}-language-menu`}>
          <LocaleOptions locale={locale} localeOptions={localeOptions} onLocaleChange={onLocaleChange} rowClassName="rounded px-3 py-2" testId={testId} />
        </PopoverSurface>
      ) : null}
    </div>
  );
}

const USER_MENU_LINK_CLASS = "flex w-full items-center gap-2 px-3 py-2 text-body text-ink transition-colors hover:bg-ink/[0.04]";

function UserAction({ user, labels, placement, styles, securityHref, menuLinks, renderLink, open, toggle, loggingOut, onLogout, localeSwitch, testId }: { user: EnterpriseUserSummary; labels: EnterpriseShellLabels; placement: ShellActionsPlacement; styles: TopbarPlacementStyles; securityHref?: string; menuLinks?: readonly EnterpriseMenuLink[]; renderLink: EnterpriseLinkRenderer; open: boolean; toggle: () => void; loggingOut: boolean; onLogout?: () => void; localeSwitch?: LocaleSwitch; testId: string }) {
  const menu = useTopbarMenuFocus(open);
  return (
    <div className={styles.userWrapper} data-test-id={`${testId}-user`}>
      <button ref={menu.triggerRef} type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={labels.userMenu} title={user.name} className={styles.userTrigger} data-test-id={`${testId}-user-trigger`}>
        <UserTriggerContent user={user} placement={placement} testId={testId} />
      </button>
      {open ? (
        <PopoverSurface ref={menu.menuRef} role="menu" aria-label={labels.userMenu} tabIndex={-1} onKeyDown={menu.onKeyDown} className={styles.userMenu} data-animation="topbar-popover" data-test-id={`${testId}-user-menu`}>
          {user.permissionSummary ? <div className="border-b border-hairline-soft px-3 py-2 text-caption text-ink-faint" data-test-id={`${testId}-user-permissions`}>{user.permissionSummary}</div> : null}
          {/* 手机顶栏放不下第三个入口、侧栏/窄轨没有独立位置:语言切换整组移到这里,仍是同一批 role/test id。 */}
          {localeSwitch ? (
            <div className="border-b border-hairline-soft py-1" data-test-id={`${testId}-user-menu-language`}>
              <div className="px-3 pb-0.5 pt-1 text-caption text-ink-faint">{labels.switchLanguage}</div>
              <LocaleOptions {...localeSwitch} rowClassName="px-3 py-2" testId={testId} />
            </div>
          ) : null}
          {menuLinks?.map((link, index) => (
            <Fragment key={`${link.href}-${index}`}>
              {renderLink({ href: link.href, role: "menuitem", className: USER_MENU_LINK_CLASS, testId: link.testId ?? `${testId}-user-menu-link-${index}`, children: link.label })}
            </Fragment>
          ))}
          {securityHref ? renderLink({ href: securityHref, role: "menuitem", className: USER_MENU_LINK_CLASS, testId: `${testId}-user-menu-security`, children: labels.securitySettings }) : null}
          {onLogout ? (
            <button type="button" role="menuitem" onClick={onLogout} disabled={loggingOut} className="flex w-full items-center gap-2 px-3 py-2 text-left text-body text-[rgb(var(--signal-ink))] transition-colors hover:bg-[rgb(var(--signal))]/[0.06] disabled:opacity-60" data-test-id={`${testId}-user-menu-logout`}>
              {loggingOut ? labels.loggingOut : labels.logout}
            </button>
          ) : null}
        </PopoverSurface>
      ) : null}
    </div>
  );
}

function GlobeIcon() { return <Icon glyph="globe" size={16} />; }
