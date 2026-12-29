"use client";

import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";

import { pickLinkBehavior, RouterLink } from "../router/router";
import type { IntentHandlers } from "./intent-episode";
import { linkClickSelection, type ClickSelection } from "./leave-confirm-signal";
import { tabPanelId, tabTriggerId } from "./tab-ids";
import type { TabDefinition } from "./tabs";

/**
 * TabList 的单个触发器:按钮(默认)或链接(`href`,经 RouterLink 走宿主路由 / 原生 <a>)。
 * 链接页签:点击由路由跳转(Ctrl / ⌘ 点击照常新开);RouterLink 不接收 id / aria-selected / tabIndex,
 * 这些 tab 属性在绘制前写到它渲染出的 <a> 上 —— 宿主 Link 不会覆盖它不认识的属性。
 */
export interface TabButtonProps {
  readonly idBase: string;
  readonly tab: TabDefinition;
  readonly selected: boolean;
  readonly focusable: boolean;
  readonly className: string | undefined;
  readonly register: (key: string, node: HTMLElement | null) => void;
  /** `selection`:这次点击的先行选中许可(`linkClickSelection`):新开标签页为 `false`,被未保存守卫截下时为守卫的结果。 */
  readonly onSelect: (key: string, selection?: ClickSelection) => void;
  /** TabList `onTabIntent` 的指针 / 焦点处理;链接页签挂在外层 span 上(React 的 enter / focus 事件经它冒泡)。 */
  readonly intent?: IntentHandlers;
}

function TabContent({ tab }: { tab: TabDefinition }) {
  return (
    <>
      {tab.label}
      {tab.count === undefined ? null : (
        <span className="ml-1.5 tabular-nums text-caption text-ink-faint" data-part="tab-count">
          {tab.count}
        </span>
      )}
    </>
  );
}

/** 写到 DOM 上的 tab 属性(按钮直接作为 props,链接在 layout effect 里补写)。 */
function tabAttributes(idBase: string, tab: TabDefinition, selected: boolean, focusable: boolean): Record<string, string> {
  const attributes: Record<string, string> = {
    id: tabTriggerId(idBase, tab.key),
    "aria-selected": selected ? "true" : "false",
    tabindex: focusable ? "0" : "-1",
  };
  if (selected) attributes["aria-controls"] = tabPanelId(idBase, tab.key);
  return attributes;
}

/** 只写与 DOM 现值不同的属性:每次提交都对一遍,但不产生无谓的 DOM 写入(不触发 MutationObserver / 样式重算)。 */
function syncAttributes(node: HTMLElement, attributes: Readonly<Record<string, string>>) {
  for (const [name, value] of Object.entries(attributes)) {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
}

function LinkTab({ idBase, tab, selected, focusable, className, register, onSelect, intent, href }: TabButtonProps & { href: string }) {
  const holder = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    const anchor = holder.current?.querySelector<HTMLElement>('[role="tab"]');
    if (!anchor) return;
    register(tab.key, anchor);
    syncAttributes(anchor, tabAttributes(idBase, tab, selected, focusable));
    if (!selected && anchor.hasAttribute("aria-controls")) anchor.removeAttribute("aria-controls");
    syncAttributes(anchor, tab.dataAttributes ?? {});
    return () => register(tab.key, null);
  });
  return (
    // display: contents:不产生盒子,链接仍是 tablist 的 flex 子项。
    <span ref={holder} className="contents" data-part="tab-link" {...intent}>
      <RouterLink {...pickLinkBehavior(tab)} href={href} role="tab" className={className} testId={tab.testId} onClick={(event) => onSelect(tab.key, linkClickSelection(event, tab.target))}>
        <TabContent tab={tab} />
      </RouterLink>
    </span>
  );
}

export function TabButton(props: TabButtonProps): ReactNode {
  const { idBase, tab, selected, focusable, className, register, onSelect, intent } = props;
  const attach = useCallback((node: HTMLButtonElement | null) => register(tab.key, node), [register, tab.key]);
  if (tab.href !== undefined && !tab.disabled) return <LinkTab {...props} href={tab.href} />;
  return (
    <button
      type="button"
      role="tab"
      id={tabTriggerId(idBase, tab.key)}
      aria-selected={selected}
      aria-controls={selected ? tabPanelId(idBase, tab.key) : undefined}
      tabIndex={focusable ? 0 : -1}
      ref={attach}
      disabled={tab.disabled}
      aria-disabled={tab.disabled || undefined}
      onClick={() => {
        if (!tab.disabled) onSelect(tab.key);
      }}
      className={className}
      data-test-id={tab.testId}
      {...tab.dataAttributes}
      {...intent}
    >
      <TabContent tab={tab} />
    </button>
  );
}
