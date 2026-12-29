"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

import { Icon } from "../icons/icon";
import { ActionMenu, type ActionMenuItem, type ActionMenuTriggerArgs } from "../primitives/action-menu";
import { Button } from "../primitives/button";
import { HoverCard } from "../primitives/hover-card";
import type { DocumentParagraph, DocumentSide, ReaderParagraphAction, ReaderParagraphNote } from "./document-reader-model";

/**
 * 段落一侧的右栏:标注(如「待复核」)+「⋯」动作菜单。不在文字流里 —— 标注文字由 CSS `content` 画出(选中复制不带),
 * 读屏按阅读顺序读 `role="img"` 的名称;有 `title` 时外包 HoverCard(悬停 / 聚焦 / 点按都看得到)。
 */

const NOTE_TONE = {
  neutral: "text-ink-faint",
  warning: "bg-amber-soft text-amber",
} as const;
const NOTE_CLASS = "inline-block select-none whitespace-nowrap rounded-[2px] px-1 text-caption leading-5 before:content-[attr(data-label)]";
/** 细指针下悬停 / 焦点进入本列才显示,菜单打开时保持;粗指针(触屏)常显。只改透明度,不占位变化。 */
const TRIGGER_REVEAL =
  "pointer-fine:opacity-0 pointer-fine:group-hover/reader-cell:opacity-100 pointer-fine:group-focus-within/reader-cell:opacity-100 pointer-fine:aria-expanded:opacity-100";
/** 「⋯」槽位:给了 `paragraphActions` 时每列都留,某段有没有动作都不改正文宽度。 */
export const ACTIONS_SLOT_CLASS = "inline-flex w-6 shrink-0 justify-center";

/** 标注节点的 id(「⋯」的 `aria-describedby` 指向它)。 */
export function noteDomId(paragraphDomId: string, side: DocumentSide): string {
  return `${paragraphDomId}-${side}-note`;
}

/** 可见的标注:字在伪元素里(选中复制不带),读屏名 = label;`title` 经 HoverCard 显示与描述。 */
export function ReaderNote({ note, id }: { note: ReaderParagraphNote; id: string }) {
  const tone = note.tone ?? "neutral";
  const chip = <span id={id} role="img" aria-label={note.label} data-label={note.label} data-tone={tone} data-part="reader-note" className={`${NOTE_CLASS} ${NOTE_TONE[tone]}`} />;
  return note.title ? <HoverCard content={note.title}>{chip}</HoverCard> : chip;
}

interface ParagraphActionsProps {
  actions: readonly ReaderParagraphAction[];
  paragraph: DocumentParagraph;
  side: DocumentSide;
  /** 已格式化的读屏名(「段落操作：权利要求第 2 段译文」)。 */
  label: string;
  describedBy?: string;
  testId?: string;
}

function toMenuItems(actions: readonly ReaderParagraphAction[], paragraph: DocumentParagraph, side: DocumentSide): ActionMenuItem[] {
  return actions.map((action) => ({
    key: action.key,
    label: action.label,
    disabled: action.disabled,
    reason: action.reason,
    danger: action.danger,
    onSelect: () => action.onSelect(paragraph, side),
  }));
}

type Pending = { kind: "click" } | { kind: "key"; key: string } | null;

/**
 * 把 ActionMenu 接到已存在的「⋯」按钮上(不渲染自己的触发器,按钮不重挂、焦点不丢):
 * 每次提交把定位锚点 / id / aria-controls 落到按钮上,并补放挂载前那一下点按或方向键。
 */
function TriggerBridge({ args, buttonRef, argsRef, pending }: {
  args: ActionMenuTriggerArgs;
  buttonRef: RefObject<HTMLButtonElement | null>;
  argsRef: RefObject<ActionMenuTriggerArgs | null>;
  pending: RefObject<Pending>;
}) {
  useLayoutEffect(() => {
    const node = buttonRef.current;
    argsRef.current = args;
    args.ref(node);
    if (!node) return;
    node.id = args.props.id;
    const controls = args.props["aria-controls"];
    if (controls) node.setAttribute("aria-controls", controls);
    else node.removeAttribute("aria-controls");
    const replay = pending.current;
    pending.current = null;
    if (replay?.kind === "click") args.props.onClick();
    if (replay?.kind === "key") args.props.onKeyDown({ key: replay.key, preventDefault() {} } as KeyboardEvent<HTMLElement>);
  });
  return null;
}

/**
 * 「⋯」:先只渲染一枚轻量按钮;悬停 / 聚焦 / 按下时才挂 ActionMenu(长文每段一整套菜单太重)。
 * 菜单是库的 ActionMenu:portal 到 body,↑↓ / Home / End / 空格 / Esc,关闭后焦点回到这枚按钮。
 */
export function ParagraphActions({ actions, paragraph, side, label, describedBy, testId }: ParagraphActionsProps) {
  const [armed, setArmed] = useState(false);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const argsRef = useRef<ActionMenuTriggerArgs | null>(null);
  const pending = useRef<Pending>(null);
  const arm = () => setArmed(true);
  const onClick = () => {
    if (argsRef.current) {
      argsRef.current.props.onClick();
      return;
    }
    pending.current = { kind: "click" };
    arm();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (argsRef.current) {
      argsRef.current.props.onKeyDown(event);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    pending.current = { kind: "key", key: event.key };
    arm();
  };
  return (
    <span className={ACTIONS_SLOT_CLASS} data-part="reader-paragraph-actions">
      <Button
        ref={buttonRef}
        type="button"
        iconOnly
        size="xs"
        variant="ghost"
        aria-label={label}
        aria-describedby={describedBy}
        aria-haspopup="menu"
        aria-expanded={open}
        className={TRIGGER_REVEAL}
        testId={testId}
        onPointerEnter={arm}
        onPointerDown={arm}
        onFocus={arm}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <Icon glyph="ellipsis" size={16} />
      </Button>
      {armed ? (
        <ActionMenu
          items={toMenuItems(actions, paragraph, side)}
          onOpenChange={setOpen}
          testId={testId}
          renderTrigger={(args) => <TriggerBridge args={args} buttonRef={buttonRef} argsRef={argsRef} pending={pending} />}
        />
      ) : null}
    </span>
  );
}
