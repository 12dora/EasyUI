"use client";

/** `PlateInput` 的候选车牌(宿主给的历史车牌):筛选、锚定列表、↑ / ↓ / 回车。 */

import { useState, type KeyboardEvent, type MouseEvent } from "react";

import { plateText } from "../plate/plate";
import { verticalStepOf } from "../primitives/action-menu-keys";
import { AnchoredPopover } from "../primitives/anchored-popover";
import { HighlightText } from "../primitives/highlight-text";
import { partId } from "../primitives/test-id";
import type { PlateDraft } from "./plate-input-draft";

/** 浮层外观(同库内其他锚定列表)。完整字面量,Tailwind 才扫得到。 */
const PANEL_CLASS = "rounded-[var(--radius-control)] border border-ink/10 bg-paper py-1 text-body text-ink outline-none";
const OPTION_CLASS = "flex w-full cursor-pointer items-center px-3 py-1.5 text-left whitespace-nowrap data-[active=true]:bg-paper-deep hover:bg-paper-deep";

/** 候选:聚焦后还没打字列出全部;打了字按规范写法包含筛,已选省份时只留同省的。 */
export function filterCandidates(options: readonly string[] | undefined, draft: PlateDraft, filtering: boolean): string[] {
  const all = [...new Set((options ?? []).map((option) => plateText(option)).filter(Boolean))];
  const needle = filtering ? plateText(draft.rest) : "";
  if (!needle) return all;
  return all.filter((option) => (!draft.province || option.startsWith(draft.province)) && option.includes(needle));
}

interface CandidateListProps {
  open: boolean;
  anchorRef: { current: HTMLElement | null };
  id: string;
  items: readonly string[];
  active: number;
  query: string;
  label: string;
  onPick: (value: string) => void;
  onDismiss: () => void;
  testId?: string;
}

export function CandidateList({ open, anchorRef, id, items, active, query, label, onPick, onDismiss, testId }: CandidateListProps) {
  return (
    <AnchoredPopover open={open} anchorRef={anchorRef} onDismiss={onDismiss} returnFocus={false} matchAnchorWidth className={PANEL_CLASS} testId={partId(testId, "options")}>
      <ul role="listbox" id={id} aria-label={label} className="m-0 list-none p-0">
        {items.map((item, index) => (
          <li
            key={item}
            role="option"
            id={`${id}-${index}`}
            aria-selected={index === active}
            data-active={index === active}
            className={OPTION_CLASS}
            onMouseDown={(event: MouseEvent) => event.preventDefault()}
            onClick={() => onPick(item)}
            data-part="plate-option"
            data-test-id={partId(testId, "option")}
          >
            <HighlightText text={item} query={query} />
          </li>
        ))}
      </ul>
    </AnchoredPopover>
  );
}

/**
 * 候选列表的开合与键盘(↑ / ↓ / 回车)。`open` 即「真的看得见」:有候选、想开(聚焦 / 打字)且 `enabled`
 * (面板没开、不是禁用 / 只读);看不见时回车不选。
 */
export function useCandidates(items: readonly string[], pick: (value: string) => void, enabled: boolean) {
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(-1);
  const open = wanted && enabled && items.length > 0;
  const show = () => {
    setWanted(true);
    setActive(-1);
  };
  const hide = () => {
    setWanted(false);
    setActive(-1);
  };
  const shown = Math.min(active, items.length - 1);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!enabled) return;
    const step = verticalStepOf(event.key);
    if (step !== null) {
      if (items.length === 0) return;
      event.preventDefault();
      setWanted(true);
      setActive((current) => (current < 0 && step < 0 ? items.length - 1 : (current + step + items.length) % items.length));
      return;
    }
    const item = items[shown];
    if (event.key === "Enter" && open && shown >= 0 && item !== undefined) {
      event.preventDefault();
      pick(item);
    }
  };
  return { open, active: shown, show, hide, onKeyDown };
}
