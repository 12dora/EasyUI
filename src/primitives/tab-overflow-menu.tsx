"use client";

/**
 * `TabList overflow="menu"` 的「+N」菜单按钮(内部模块,由 tab-overflow 按需加载):
 * MenuButton → ActionMenu → 浮层定位只在条上真的出现「+N」时才进包。
 */
import { useCallback, useEffect, useRef, type ReactNode } from "react";

import type { NavClickEvent } from "../router/plain-nav-click";
import { pickLinkBehavior } from "../router/router";
import { linkClickSelection, type ClickSelection } from "./leave-confirm-signal";
import type { ActionMenuItem } from "./action-menu-item";
import type { TabIntentFor } from "./tab-intent";
import { MenuButton } from "./action-menu-buttons";
import { MenuLinkClickContext } from "./menu-link-click";
import type { RetryFocus } from "./tab-overflow-trigger";
import type { TabDefinition } from "./tabs";

type SelectTab = (key: string, selection?: ClickSelection) => void;

/** 本次选中的先行选中许可(读后即清);没有记录(命令项、键盘选中)按普通处理。 */
type TakePlain = (key: string) => ClickSelection;

function menuItem(tab: TabDefinition, onSelect: SelectTab, intentFor: TabIntentFor, takePlain: TakePlain): ActionMenuItem {
  return {
    ...intentFor(tab.key, false, tab.disabled),
    ...pickLinkBehavior(tab),
    key: tab.key,
    label: tab.label,
    textValue: typeof tab.label === "string" ? tab.label : undefined,
    hint: tab.count,
    disabled: tab.disabled,
    href: tab.disabled ? undefined : tab.href,
    onSelect: () => onSelect(tab.key, takePlain(tab.key)),
  };
}

export interface TabOverflowMenuButtonProps {
  readonly tabs: readonly TabDefinition[];
  readonly onSelect: SelectTab;
  readonly intentFor: TabIntentFor;
  /** 读屏名(「更多页签（N）」)。 */
  readonly name: string;
  /** 可见文字(「+N」)。 */
  readonly short: string;
  /** 加载失败时触发器的读屏名 / 提示(点击重试)。 */
  readonly failedName: string;
  /** 重试由触发器上的键盘 / 点击发起时为真:真实菜单按钮出现后接过焦点。 */
  readonly retryFocus: RetryFocus;
  readonly testId?: string;
}

/**
 * 链接页签只有普通点击(当前窗口导航)才先画成选中;Ctrl / ⌘ / 中键 / `target="_blank"` 只回调。
 * 菜单经内部通道在 `onSelect` 之前报告那次点击,这里记下、`onSelect` 时读走。
 */
function usePlainClicks(tabs: readonly TabDefinition[]) {
  const plain = useRef(new Map<string, ClickSelection>());
  const record = useCallback(
    (key: string, event: NavClickEvent) => {
      const tab = tabs.find((candidate) => candidate.key === key);
      plain.current.set(key, linkClickSelection(event, tab?.target));
    },
    [tabs],
  );
  const take = useCallback<TakePlain>((key) => {
    const value = plain.current.get(key) ?? true;
    plain.current.delete(key);
    return value;
  }, []);
  return { record, take };
}

export function TabOverflowMenuButton({ tabs, onSelect, intentFor, name, short, retryFocus, testId }: TabOverflowMenuButtonProps): ReactNode {
  const slot = useRef<HTMLSpanElement | null>(null);
  const clicks = usePlainClicks(tabs);
  useEffect(() => {
    if (!retryFocus.current) return;
    retryFocus.current = false;
    slot.current?.querySelector("button")?.focus();
  }, [retryFocus]);
  // contents:不产生盒子,只用来在重试成功后找到真实触发器
  return (
    <span ref={slot} className="contents">
      <MenuLinkClickContext.Provider value={clicks.record}>
        <MenuButton variant="ghost" size="sm" placement="bottom-end" items={tabs.map((tab) => menuItem(tab, onSelect, intentFor, clicks.take))} testId={testId}>
          <span className="sr-only">{name}</span>
          <span aria-hidden="true" className="tabular-nums">
            {short}
          </span>
        </MenuButton>
      </MenuLinkClickContext.Provider>
    </span>
  );
}
