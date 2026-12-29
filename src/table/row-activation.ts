"use client";

/**
 * 整行激活(`rowHref` / `onRowActivate`)—— DataTable / ClientTable / DataTableShell / TableCards 共用。
 *
 * 行是 `<tr>`(或卡片 `<li>`),不能包进 `<a>`,所以这里在行上复刻链接的手感(与 `RouterLink` 同一套规矩):
 * - 普通左键 / 回车:先调 `onRowActivate`,没被 `preventDefault` 且有 `rowHref` 就走 `useEasyRouter().navigate`;
 * - ⌘ / Ctrl / Shift + 点击、⌘ / Ctrl + 回车、中键:`rowHref` 在新标签页打开(不调路由);
 * - 行可聚焦(`tabIndex=0`),带聚焦环与手形指针;有地址的行带 `aria-roledescription`「链接」:
 *   行仍是 `row` / `listitem`(换成 `role="link"` 会拆掉表格结构,行内按钮也成了链接里嵌套的控件),读屏据此读出「链接」;
 *   键盘同链接:回车激活(空格不激活,留给页面滚动)。
 * - 点在行内自己可交互的元素上(链接、按钮、勾选框、输入框、菜单项、`data-row-activation="ignore"` / `data-row-click="ignore"`)
 *   或从行内弹出层(Portal,React 事件会冒泡上来但 DOM 不在行内)冒上来的点击,一律不算;
 * - 拖选文字后的那次点击不算(用户在复制,不是要跳转)。
 * 两者都不给时返回 `null`,行上什么都不加,与旧行为完全一致。
 *
 * 读屏的「链接列表」只收真正的 `<a>`:整行激活只是指针 / 键盘的便利(虚拟表体的行还是普通 `div`)。
 * 需要读屏能找到的入口时,在主列(名称 / 单号)或卡片标题里放一个有名字的 `RouterLink`,
 * 指向同一个 `rowHref`;行内链接的点击不触发整行激活,不会跳两次。
 */

import type { TableProps } from "antd";
import { useMemo, type HTMLAttributes, type KeyboardEvent, type MouseEvent } from "react";

import type { BilingualLabels } from "../label-locale";
import { isImeKeyEvent } from "../primitives/ime";
import { useEasyRouter } from "../router";
import { useDefaultLabels } from "../use-default-labels";

interface RowActivationLabels {
  /** 有 `rowHref` 的行的角色说明(`aria-roledescription`)。 */
  link: string;
}

const ROW_ACTIVATION_LABEL_CATALOG: BilingualLabels<RowActivationLabels> = {
  name: "rowActivation",
  "zh-CN": { link: "链接" },
  en: { link: "link" },
};

export type RowActivateEvent = MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>;

export interface RowActivationOptions<T> {
  /**
   * 行的目标地址;返回 `undefined` 的行不可跳转(仍会调 `onRowActivate`)。
   * 整行激活不进读屏的链接列表:主列(名称 / 单号 / 收款人)里同时放一个有名字的 `RouterLink` 指向同一地址。
   */
  rowHref?: (row: T) => string | undefined;
  /** 行被激活(普通点击 / 回车,含带修饰键的点击);调 `event.preventDefault()` 可拦下 `rowHref` 的跳转。 */
  onRowActivate?: (row: T, event: RowActivateEvent) => void;
}

/** 行内自带语义的元素:点在它们上面不触发整行激活。 */
export const ROW_INTERACTIVE_SELECTOR = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  '[role="button"]',
  '[role="checkbox"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="switch"]',
  '[role="tab"]',
  '[contenteditable="true"]',
  '[role="combobox"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[role="radio"]',
  '[role="option"]',
  '[role="textbox"]',
  // 自己可聚焦的元素(组件库的自定义控件常常只有 tabindex、没有 role)。
  '[tabindex]:not([tabindex="-1"])',
  '[data-row-activation="ignore"]',
  // 整行点击切换展开(`toggleOnRowClick`)的同名豁免:同一类「点这里别当成点行」的元素,两处共用一条判定。
  '[data-row-click="ignore"]',
  // antd 控件的根:箭头、后缀图标、取值层这些子节点没有 role,点上去也不能被当成点行。
  ".ant-select",
  ".ant-picker",
  ".ant-input-number",
  ".ant-cascader",
  ".ant-slider",
  ".ant-rate",
  ".ant-upload",
  ".ant-tag-close-icon",
  // 勾选列 / 展开箭头列整格都算控件:点歪了落在格子留白上,也不该被带去详情页。
  ".ant-table-selection-column",
  ".ant-table-row-expand-icon-cell",
].join(",");

/** 可激活行的外观:手形指针 + 键盘聚焦环(与 ListRow 同一套)。 */
export const ROW_ACTIVATABLE_CLASS =
  "cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[rgb(var(--amber))]";

export type RowElementProps = HTMLAttributes<HTMLElement> & { "data-activatable"?: "true" };

export interface RowActivation<T> {
  /** 某一行要加到行元素上的属性(事件、tabIndex、类名)。 */
  propsFor: (row: T) => RowElementProps;
}

/** 节点是否属于本行本身(排除单元格 / 卡片里嵌套表格或内层 `[data-row-key]` 行的后代)。 */
export function belongsToRow(row: HTMLElement, node: Element): boolean {
  const nestedTable = node.closest("table");
  if (nestedTable && nestedTable !== row && row.contains(nestedTable)) return false;
  if (row.tagName === "TR" && node.closest("tr") !== row) return false;
  if (row.hasAttribute("data-row-key") && node.closest("[data-row-key]") !== row) return false;
  return true;
}

/** 事件是否真的落在行本身(而不是行内控件 / 嵌套表格 / 弹出层)。 */
function hitsRow(event: MouseEvent<HTMLElement>): boolean {
  const row = event.currentTarget;
  const target = event.target;
  if (!(target instanceof Element) || !row.contains(target) || !belongsToRow(row, target)) return false;
  const control = target.closest(ROW_INTERACTIVE_SELECTOR);
  return !control || control === row || !row.contains(control);
}

function hasTextSelection(): boolean {
  if (typeof window === "undefined" || typeof window.getSelection !== "function") return false;
  const selection = window.getSelection();
  return Boolean(selection && selection.type === "Range" && selection.toString().length > 0);
}

/**
 * 一次「点在行本身上的普通左键点击」:未被拦下、左键、没点在行内控件上、不是拖选文字结束时的那一下。
 * 整行打开(useRowActivation)与整行展开(toggleOnRowClick)共用这一条判定。
 */
export function isPlainRowClick(event: MouseEvent<HTMLElement>): boolean {
  return !event.defaultPrevented && event.button === 0 && hitsRow(event) && !hasTextSelection();
}

function openInNewTab(href: string): void {
  if (typeof window !== "undefined") window.open(href, "_blank", "noopener");
}

interface ActivateOptions<T> extends RowActivationOptions<T> {
  row: T;
  event: RowActivateEvent;
  newTab: boolean;
  navigate: (href: string) => void;
}

/** 一次激活:先回调,再(未被拦下时)跳转。 */
function activate<T>({ row, event, newTab, rowHref, onRowActivate, navigate }: ActivateOptions<T>): void {
  onRowActivate?.(row, event);
  const href = rowHref?.(row);
  if (event.defaultPrevented || !href) return;
  if (newTab) openInNewTab(href);
  else navigate(href);
}

/** `rowHref` / `onRowActivate` → 每行的属性;两者都没给时为 `null`。 */
export function useRowActivation<T>({ rowHref, onRowActivate }: RowActivationOptions<T>): RowActivation<T> | null {
  const { navigate } = useEasyRouter();
  const linkLabel = useDefaultLabels(ROW_ACTIVATION_LABEL_CATALOG).link;
  return useMemo(() => {
    if (!rowHref && !onRowActivate) return null;
    const run = (row: T, event: RowActivateEvent, newTab: boolean) =>
      activate({ row, event, newTab, rowHref, onRowActivate, navigate: (href) => navigate(href) });
    const propsFor = (row: T): RowElementProps => ({
      tabIndex: 0,
      className: ROW_ACTIVATABLE_CLASS,
      "data-activatable": "true",
      ...(rowHref?.(row) ? { "aria-roledescription": linkLabel } : {}),
      onClick: (event) => {
        if (!isPlainRowClick(event)) return;
        run(row, event, event.metaKey || event.ctrlKey || event.shiftKey);
      },
      // 中键:只有 rowHref 才有意义(新标签页打开),不调 onRowActivate —— 与链接的中键一致。
      onAuxClick: (event) => {
        if (event.button !== 1 || !hitsRow(event)) return;
        const href = rowHref?.(row);
        if (href) openInNewTab(href);
      },
      // 有 rowHref 时中键按下不触发浏览器的自动滚动。
      onMouseDown: (event) => {
        if (event.button === 1 && rowHref?.(row) && hitsRow(event)) event.preventDefault();
      },
      onKeyDown: (event) => {
        if (event.key !== "Enter" || event.target !== event.currentTarget || isImeKeyEvent(event)) return;
        // 先激活再 preventDefault:activate 用 defaultPrevented 判断宿主 onRowActivate 是否拦下跳转。
        run(row, event, event.metaKey || event.ctrlKey);
        event.preventDefault();
      },
    });
    return { propsFor };
  }, [rowHref, onRowActivate, navigate, linkLabel]);
}

/** 两个处理器串起来:宿主的先跑;宿主 `preventDefault` 了,后面那一步自己会看到并跳过。 */
function chain<E>(first: ((event: E) => void) | undefined, second: ((event: E) => void) | undefined): ((event: E) => void) | undefined {
  if (!first) return second;
  if (!second) return first;
  return (event: E) => {
    first(event);
    second(event);
  };
}

/** 宿主 `onRow` 返回的属性 + 行激活属性:类名拼接、点击 / 中键 / 按下 / 键盘四个事件串联,其余宿主值优先。 */
export function mergeRowProps(host: HTMLAttributes<HTMLElement> | undefined, own: RowElementProps | undefined): RowElementProps {
  if (!own) return host ?? {};
  if (!host) return own;
  return {
    ...own,
    ...host,
    className: [own.className, host.className].filter(Boolean).join(" "),
    onClick: chain(host.onClick, own.onClick),
    onAuxClick: chain(host.onAuxClick, own.onAuxClick),
    onMouseDown: chain(host.onMouseDown, own.onMouseDown),
    onKeyDown: chain(host.onKeyDown, own.onKeyDown),
  };
}

/** 包一层 antd `onRow`:宿主的 `onRow` 照旧生效,再叠上行激活;没有行激活时原样返回宿主的 `onRow`。 */
export function withRowActivation<T>(onRow: TableProps<T>["onRow"], activation: RowActivation<T> | null): TableProps<T>["onRow"] {
  if (!activation) return onRow;
  return (record, index) => mergeRowProps(onRow?.(record, index), activation.propsFor(record));
}
