"use client";

/**
 * `Field` 的浮出式消息(`errorDisplay="tooltip"`,EditableTable 表格形态的单元格 / RepeatableRows 行内排版):
 * 错误、警告(含 antd `warningOnly`)、提示、说明都不占版面 —— 控件照常红框,消息挂在控件槽上:鼠标悬停 / 键盘聚焦控件时在控件上方浮出,
 * 触屏点按控件即浮出(点外面 / 失焦收起);报错时焦点已在控件里(提交校验后聚焦首个错误字段)也立即浮出。长句在浮层里折行,所在行的高度不随消息出现 / 消失而变。
 * 鼠标悬停 300ms 才浮出(扫过密集表格不闪),键盘聚焦 / 触屏点按立即浮出。浮层不可交互(`pointer-events: none`):
 * 悬停、点击穿过它落到下面的格子。控件自己的下拉开着(后代 `aria-expanded="true"`)时不显示,下拉关上后照原状态回来
 * (焦点还在控件里时直接浮出);鼠标在选择框上按下(要开下拉)即收起。日期面板等 antd 弹层层级在浮层之上,不被它遮住。
 * 下拉是 portal,React 事件会从下拉里的选项冒泡到控件槽:槽上的指针 / 点击接线只认 DOM 上真在槽里的目标。
 * 只有警告、没有错误时,控件槽描一圈警示色(`data-tip="warning"`,描边压在控件边框上,不占位)提醒「这里有话」;错误照常红框;
 * 中性的提示 / 说明不加描边。
 * 读屏一侧:各条消息另以视觉隐藏节点常驻(id 即控件 aria-describedby 里的那几个),浮层只是可见副本(对读屏隐藏,不读两遍)。
 * 开合接线、定位与外观与 `HoverCard` / Field `help` 同一套(`useHoverFocusOpen` + `AnchoredPopover` + 说明浮层外观)。
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { AnchoredPopover } from "./anchored-popover";
import { LAYER_Z } from "./layer-tiers";
import { POPOVER_TOOLTIP_OFFSET, TOOLTIP_CLASS } from "./popover-timing";
import { isTouchLike, useHoverFocusOpen, type HoverFocusOpen, type HoverFocusTriggerHandlers } from "./use-hover-focus-open";

/** 错误 / 警告用与控件下方消息行相同的颜色(signal-ink / status-pending-ink);提示 / 说明沿用说明浮层的 ink-soft。浮层限宽 18rem,长句折行。 */
const ERROR_TEXT_CLASS = "block text-[rgb(var(--signal-ink))]";
const WARNING_TEXT_CLASS = "block text-[rgb(var(--status-pending-ink))]";
const NOTE_TEXT_CLASS = "block";

/** 浮层是读屏隐藏的可见副本,不接指针:悬停 / 点击穿过它落到下面的格子(格子密排时浮层盖着上一行)。 */
const TIP_CLASS = `${TOOLTIP_CLASS} pointer-events-none`;

/** 鼠标悬停多久才浮出(ms):指针扫过一排格子时不逐个闪出。键盘聚焦与触屏点按不等。 */
const TIP_HOVER_DELAY_MS = 300;

/** 浮层层级 `LAYER_Z.fieldTip`(见 layer-tiers.ts);内联样式压过 AnchoredPopover 的 z 类。 */
const TIP_STYLE = { zIndex: LAYER_Z.fieldTip } as const;

/** 浮出式消息:错误优先于警告、警告优先于提示(让位的不显示、也不进 aria-describedby),说明句始终在后。 */
export interface FieldTipMessages {
  readonly hint?: ReactNode;
  readonly warning?: ReactNode;
  readonly error?: ReactNode;
  readonly description?: ReactNode;
  readonly hintId?: string;
  readonly warningId?: string;
  readonly errorId?: string;
  readonly descriptionId?: string;
}

/** 控件槽上的提醒:只有警告、没有错误时为 `warning`(警示色描边);其余(含中性提示 / 说明)为 undefined。 */
export type FieldTipCue = "warning" | undefined;

type TargetLike = { readonly target: EventTarget | null };

/** 控件槽上的接线:指针按下 / 点击要看事件目标(滤掉从 portal 下拉冒泡上来的),其余同 `useHoverFocusOpen`。 */
export interface FieldTipSlotHandlers extends Omit<HoverFocusTriggerHandlers, "onPointerDown" | "onClick"> {
  onPointerDown(event: TargetLike & { readonly pointerType: string }): void;
  onClick(event: TargetLike): void;
}

export interface FieldErrorTip {
  /** 控件槽(锚点)的 ref;浮层按它定位。 */
  readonly anchorRef: RefObject<HTMLDivElement | null>;
  /** 挂到控件槽上的开合接线;没有浮出式消息时为 undefined(槽上不挂任何监听)。 */
  readonly handlers: FieldTipSlotHandlers | undefined;
  /** 视觉隐藏的消息节点 + 浮层;没有消息时为 null。 */
  readonly node: ReactNode;
  /** 写到控件槽 `data-tip` 上的提醒。 */
  readonly cue: FieldTipCue;
}

function cueOf(messages: FieldTipMessages): FieldTipCue {
  return filled(messages.warning) && !filled(messages.error) ? "warning" : undefined;
}

function filled(node: ReactNode): boolean {
  return node !== null && node !== undefined && node !== false && node !== "";
}

/** 控件自己的弹层开着(槽内后代 `aria-expanded="true"`,如 Select 的 combobox 输入框):跟着属性变化更新。 */
function useOwnPopupOpen(anchorRef: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const anchor = anchorRef.current;
    if (!active || !anchor) return undefined;
    const read = () => setExpanded(anchor.querySelector("[aria-expanded='true']") !== null);
    read();
    const observer = new MutationObserver(read);
    observer.observe(anchor, { subtree: true, attributes: true, attributeFilter: ["aria-expanded"] });
    return () => observer.disconnect();
  }, [anchorRef, active]);
  return active && expanded;
}

/** 报错的那一刻焦点已在控件里(提交校验后聚焦到首个错误字段、边输边校验):直接浮出,不必再移开鼠标重进。 */
function useShowWhenFocused(error: boolean, anchorRef: RefObject<HTMLElement | null>, show: () => void) {
  useEffect(() => {
    if (error && anchorRef.current?.contains(document.activeElement)) show();
  }, [error, anchorRef, show]);
}

/** 下拉关上(开 → 关)时焦点还在控件里(选了一项、Esc):直接浮出,不必再点一次。 */
function useShowAfterPopup(popupOpen: boolean, anchorRef: RefObject<HTMLElement | null>, show: () => void) {
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !popupOpen && anchorRef.current?.contains(document.activeElement)) show();
    was.current = popupOpen;
  }, [popupOpen, anchorRef, show]);
}

/** 事件目标在槽的 DOM 里(不是 portal 下拉里的选项经 React 树冒泡上来的)。 */
function ownTarget(anchorRef: RefObject<HTMLElement | null>, event: TargetLike): boolean {
  return event.target instanceof Node && anchorRef.current?.contains(event.target) === true;
}

/**
 * 鼠标 / 笔在控件上按下(要打开下拉、日期面板):先收起浮层。触屏点按控件:浮出(不切换 —— 点控件多半是在开 / 关它的下拉,
 * 切换会在下拉关上时把浮层一起关掉);点外面 / 失焦照常收起。portal 下拉里冒泡上来的按下 / 点击一律不理。
 */
function triggerHandlers(card: HoverFocusOpen, anchorRef: RefObject<HTMLElement | null>, touch: RefObject<boolean>): FieldTipSlotHandlers {
  return {
    ...card.trigger,
    onPointerDown: (event) => {
      if (!ownTarget(anchorRef, event)) return;
      touch.current = isTouchLike(event.pointerType);
      card.trigger.onPointerDown(event);
      if (!touch.current) card.hide();
    },
    onClick: (event) => {
      if (!ownTarget(anchorRef, event)) return;
      if (!touch.current) {
        card.trigger.onClick();
        return;
      }
      touch.current = false;
      // 清掉共用接线里的触屏标记(它只在 click 里清),再打开。
      card.trigger.onPointerCancel();
      card.show();
    },
  };
}

/** 错误 / 警告 / 提示三者同一位置:最优先的那一条。 */
function leadOf({ hint, warning, error }: FieldTipMessages): "error" | "warning" | "hint" | null {
  if (filled(error)) return "error";
  if (filled(warning)) return "warning";
  return filled(hint) ? "hint" : null;
}

function SrMessages({ hint, warning, error, description, hintId, warningId, errorId, descriptionId }: FieldTipMessages) {
  const lead = leadOf({ hint, warning, error });
  return (
    <>
      {lead === "hint" ? <span id={hintId} className="sr-only">{hint}</span> : null}
      {lead === "warning" ? (
        <span id={warningId} className="sr-only" data-part="field-warning">
          {warning}
        </span>
      ) : null}
      {lead === "error" ? (
        <span id={errorId} className="sr-only" data-part="field-error" data-error-display="tooltip">
          {error}
        </span>
      ) : null}
      {filled(description) ? (
        <span id={descriptionId} className="sr-only" data-part="field-description">
          {description}
        </span>
      ) : null}
    </>
  );
}

/** 错误 / 警告 / 提示三者同一位置,取最优先的一条。 */
function LeadLine({ hint, warning, error }: FieldTipMessages) {
  if (filled(error)) return <span className={ERROR_TEXT_CLASS}>{error}</span>;
  if (filled(warning)) return <span className={WARNING_TEXT_CLASS}>{warning}</span>;
  return filled(hint) ? <span className={NOTE_TEXT_CLASS}>{hint}</span> : null;
}

function TipBody({ description, ...lead }: FieldTipMessages) {
  return (
    <>
      <LeadLine {...lead} />
      {filled(description) ? <span className={NOTE_TEXT_CLASS}>{description}</span> : null}
    </>
  );
}

/**
 * 浮出式消息的接线。没有消息(或不是浮出式,`messages` 为 null)时不挂监听、不渲染节点;消息消失时浮层随即关上。
 * 控件自己的下拉开着时只是不显示(开合状态不动),下拉关上后浮层回来 —— 触屏点按与键盘操作下拉后仍看得到错误。
 * 浮层的 data-test-id 为 `testId`。
 */
export function useFieldErrorTip(messages: FieldTipMessages | null, testId?: string): FieldErrorTip {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const card = useHoverFocusOpen({ openDelay: TIP_HOVER_DELAY_MS, insideRefs: [anchorRef] });
  const touch = useRef(false);
  const active = Boolean(messages && [messages.error, messages.warning, messages.hint, messages.description].some(filled));
  const popupOpen = useOwnPopupOpen(anchorRef, active);
  const { open, hide, show } = card;
  useEffect(() => {
    if (!active && open) hide();
  }, [active, open, hide]);
  useShowWhenFocused(Boolean(messages && filled(messages.error)), anchorRef, show);
  useShowAfterPopup(popupOpen, anchorRef, show);
  if (!active || !messages) return { anchorRef, handlers: undefined, node: null, cue: undefined };
  const node = (
    <>
      <SrMessages {...messages} />
      <AnchoredPopover
        ref={panelRef}
        open={open && !popupOpen}
        anchorRef={anchorRef}
        placement="top-start"
        offset={POPOVER_TOOLTIP_OFFSET}
        returnFocus={false}
        onDismiss={hide}
        aria-hidden="true"
        className={TIP_CLASS}
        style={TIP_STYLE}
        testId={testId}
      >
        <TipBody {...messages} />
      </AnchoredPopover>
    </>
  );
  return { anchorRef, handlers: triggerHandlers(card, anchorRef, touch), node, cue: cueOf(messages) };
}
