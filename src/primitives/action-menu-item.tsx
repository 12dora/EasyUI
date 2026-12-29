"use client";

import { useContext, type MouseEvent, type ReactNode } from "react";

import { useGuard } from "../permission/permission";
import type { AllowedAction, DeniedDisplay, GuardDecision, PermissionRule } from "../permission/permission-core";
import { pickLinkBehavior, RouterLink, type RouterLinkBehavior } from "../router/router";
import { toast } from "../toast";
import type { IntentHandlers } from "./intent-episode";
import { MenuLinkClickContext } from "./menu-link-click";

/** 导航项可带链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`),原样转交 RouterLink。 */
export interface ActionMenuItem extends RouterLinkBehavior, Partial<IntentHandlers> {
  key: string;
  label: ReactNode;
  /** typeahead 匹配用的纯文本;`label` 是字符串时可省略。 */
  textValue?: string;
  /**
   * 右侧次要文字(计数、快捷键等):muted、等宽数字,不截断。属于项内容,读屏名称为「label hint」;
   * typeahead 只匹配 `textValue` / 字符串 label,不受影响。
   */
  hint?: ReactNode;
  /** 前置图标(建议 `<Icon size={14} />`)。 */
  icon?: ReactNode;
  /** 破坏性动作(删除 / 作废):红色文字,建议排在最后。 */
  danger?: boolean;
  /** 不可用;没有 `reason` 时只置灰,无法解释原因的项更建议直接不放进菜单。 */
  disabled?: boolean;
  /** 不可用原因:有值即置灰(仍可聚焦),悬停提示 + 选中时 toast 说明,菜单不关闭。 */
  reason?: string;
  /** 服务端 allowed_actions 项(同 GuardedButton):`allowed: false` → 置灰带原因;`null` = key 缺失 → 隐藏。 */
  action?: AllowedAction | null;
  /** 客户端权限码规则(经 PermissionProvider 判断)。 */
  permission?: PermissionRule;
  /** 无权限时覆盖展示方式(`text` 在菜单里按置灰处理)。 */
  denied?: DeniedDisplay;
  /** 导航项:经 RouterLink(EasyRouterProvider 注入的 Link,缺省原生 `<a>`)渲染。 */
  href?: string;
  /** 命令项:选中后先关菜单再回调。无参回调(兼容约定):带可选业务参数的处理函数可直接传,不会收到事件。 */
  onSelect?: () => void;
  /**
   * 需要触发事件的选中回调(行动作的「⋯」菜单用它,与露出的按钮一致:可看修饰键;键盘 Enter / 空格同样是 click)。
   * 给了它就只调它、不再调 `onSelect`。导航项(`href`)同样回调。
   */
  onSelectEvent?: (event: MouseEvent<HTMLElement>) => void;
  /** 读屏名(覆盖可见标签):同一菜单 / 列表里有多个同名项时区分(「跟进 华东精工」)。 */
  ariaLabel?: string;
  testId?: string;
}

const ITEM_BASE =
  "flex w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left text-body outline-none transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] select-none";
const ITEM_TONE = {
  normal: "text-ink hover:bg-ink/[0.04] focus-visible:bg-ink/[0.04] focus:bg-ink/[0.04]",
  danger:
    "text-[rgb(var(--signal-ink))] hover:bg-[rgb(var(--signal))]/[0.08] focus:bg-[rgb(var(--signal))]/[0.08]",
  blocked: "cursor-not-allowed text-ink-faint focus:bg-ink/[0.04]",
} as const;

const INTENT_KEYS = ["onPointerEnter", "onPointerLeave", "onFocus", "onBlur"] as const;

/** 项上的预取意图处理(指针 / 焦点),只带给了的字段;置灰项不挂。 */
function intentOf(item: ActionMenuItem): Partial<IntentHandlers> {
  const picked: Partial<Record<(typeof INTENT_KEYS)[number], unknown>> = {};
  for (const key of INTENT_KEYS) if (item[key] !== undefined) picked[key] = item[key];
  return picked as Partial<IntentHandlers>;
}

function itemClass(tone: keyof typeof ITEM_TONE): string {
  return `${ITEM_BASE} ${ITEM_TONE[tone]}`;
}

function ItemContent({ item }: { item: ActionMenuItem }) {
  return (
    <>
      {item.icon ? (
        <span className="inline-flex size-4 shrink-0 items-center justify-center" data-part="menu-item-icon" aria-hidden="true">
          {item.icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate" data-part="menu-item-label">
        {item.label}
      </span>
      {item.hint !== undefined && item.hint !== null ? (
        <>
          {" "}
          <span className="ml-auto shrink-0 pl-4 text-caption tabular-nums text-ink-faint" data-part="menu-item-hint">
            {item.hint}
          </span>
        </>
      ) : null}
    </>
  );
}

export interface ActionMenuItemViewProps {
  item: ActionMenuItem;
  /** 选中可用项:关闭菜单(命令项随后回调 onSelect)。 */
  onActivate: (item: ActionMenuItem, event: MouseEvent<HTMLElement>) => void;
  testId?: string;
}

function announce(reason: string | null) {
  if (reason) toast.warning(reason);
}

/** 权限裁决 + 调用方的 disabled / reason 合成「是否置灰、原因是什么」。 */
function blockedReasonOf(item: ActionMenuItem, decision: GuardDecision): { blocked: boolean; reason: string | null } {
  const reason = decision.reason ?? item.reason ?? null;
  const blocked = decision.state !== "enabled" || Boolean(item.disabled) || Boolean(item.reason);
  return { blocked, reason };
}

function BlockedItem({ item, reason, testId }: { item: ActionMenuItem; reason: string | null; testId?: string }) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled="true"
      aria-label={item.ariaLabel}
      title={reason ?? undefined}
      className={itemClass("blocked")}
      data-part="menu-item"
      data-blocked="true"
      data-text={itemText(item)}
      data-test-id={testId}
      onClick={() => announce(reason)}
    >
      <ItemContent item={item} />
    </button>
  );
}

/**
 * 单个菜单项。权限语义同 GuardedButton:有权限 → 可选;被拒且有原因 → 置灰 + 原因(仍可聚焦,选中时 toast);
 * key 缺失(`action: null`)或无原因的客户端拒绝 → 不渲染。
 */
export function ActionMenuItemView({ item, onActivate, testId }: ActionMenuItemViewProps) {
  const onLinkClick = useContext(MenuLinkClickContext);
  const decision = useGuard({ rule: item.permission, action: item.action, denied: item.denied });
  if (decision.state === "hidden") return null;
  const { blocked, reason } = blockedReasonOf(item, decision);
  if (blocked) return <BlockedItem item={item} reason={reason} testId={testId} />;
  const tone = item.danger ? "danger" : "normal";
  if (item.href !== undefined) {
    return (
      <RouterLink
        {...pickLinkBehavior(item)}
        {...intentOf(item)}
        href={item.href}
        role="menuitem"
        aria-label={item.ariaLabel}
        className={itemClass(tone)}
        testId={testId}
        data-text={itemText(item)}
        onClick={(event) => {
          onLinkClick?.(item.key, event);
          onActivate(item, event);
        }}
      >
        <ItemContent item={item} />
      </RouterLink>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-label={item.ariaLabel}
      className={itemClass(tone)}
      data-part="menu-item"
      data-danger={item.danger ? "true" : undefined}
      data-text={itemText(item)}
      data-test-id={testId}
      {...intentOf(item)}
      onClick={(event) => onActivate(item, event)}
    >
      <ItemContent item={item} />
    </button>
  );
}

/** typeahead 文本:`textValue` → 字符串 label → 空(退回 DOM 文本)。 */
export function itemText(item: ActionMenuItem): string {
  if (item.textValue !== undefined) return item.textValue;
  return typeof item.label === "string" ? item.label : "";
}
