"use client";

/**
 * FileBrowser controller: derives the displayed entries, owns selection / focus / history / view / sort / search,
 * and builds the item and keyboard handlers the views wire. Rendering lives in `file-browser.tsx`.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type RefObject } from "react";

import { isTypeaheadKey, typeaheadIndex } from "../primitives/action-menu-keys";
import { isImeKeyEvent } from "../primitives/ime";
import { useMediaQuery } from "../primitives/media-query-store";
import { actionStates, type ActionState } from "./file-actions";
import {
  DEFAULT_FILE_SORT,
  EMPTY_SELECTION,
  filterEntries,
  moveIndex,
  pruneSelection,
  selectAll,
  selectionTotals,
  selectOnly,
  selectRange,
  sortEntries,
  toggleKey,
  toggleSort,
  type SelectionTotals,
} from "./file-browser-model";
import { hasContextActions, type ContextPoint } from "./file-context-menu";
import { checkUploadLimits, filesFromInput } from "./file-drop";
import { gridColumns } from "./file-icon-view";
import { pageStep } from "./file-reveal";
import { keyIntent, nextTypeaheadQuery, resetTypeahead, type KeyIntent, type TypeaheadState } from "./file-browser-keys";
import type { ItemHandlers, ListHeaderModel } from "./file-items";
import { useActionRunner, usePathReset, useRovingFocus, useViewState, type RovingFocus } from "./use-file-browser-parts";
import { useFileHistory, type FileHistory } from "./use-file-history";
import { useFileSelection, type FileSelection } from "./use-file-selection";
import type { FileBrowserAction, FileBrowserProps, FileBrowserView, FileEntry, FileSort } from "./types";

export interface FileBrowserController {
  touch: boolean;
  disabled: boolean;
  view: FileBrowserView;
  setView: (view: FileBrowserView) => void;
  query: string;
  setQuery: (query: string) => void;
  shown: readonly FileEntry[];
  totals: SelectionTotals;
  history: FileHistory;
  /** Back / Forward arrival check of the unlocked history (scroll restoration also runs while locked). */
  returning: (path: string) => boolean;
  up?: () => void;
  actions: readonly ActionState[];
  busyKey: string | null;
  runAction: (action: FileBrowserAction) => void;
  selection: FileSelection;
  focus: RovingFocus;
  menu: ContextPoint | null;
  closeMenu: () => void;
  rootRef: RefObject<HTMLElement | null>;
  bodyRef: RefObject<HTMLElement | null>;
  handlers: StableHandlers;
  optionId: (index: number) => string;
  /** Keys selected among the shown entries. */
  selected: ReadonlySet<string>;
  header: ListHeaderModel;
  pickFiles: (files: FileList) => void;
}

interface Ctx {
  touch: boolean;
  view: FileBrowserView;
  order: readonly string[];
  shown: readonly FileEntry[];
  selection: FileSelection;
  focus: RovingFocus;
  history: FileHistory;
  up?: () => void;
  open: (entry: FileEntry) => void;
  /** 宿主给了 `onOpenFile` 且面板未锁定:触屏点按文件才直接打开(否则点按仍是选择)。 */
  canOpenFile: boolean;
  openMenuAt: (x: number, y: number) => void;
  contextEnabled: boolean;
  optionId: (index: number) => string;
  typeahead: RefObject<TypeaheadState>;
}

function openTarget(ctx: Ctx): FileEntry | undefined {
  const keys = new Set(ctx.selection.latest().keys);
  const focused = ctx.shown.find((entry) => entry.key === ctx.focus.tabKey);
  if (focused && keys.has(focused.key)) return focused;
  return ctx.shown.find((entry) => keys.has(entry.key)) ?? focused;
}

function focusTo(ctx: Ctx, index: number, extend: boolean): void {
  const key = ctx.order[index];
  if (key === undefined) return;
  ctx.focus.set(key, true);
  const state = ctx.selection.latest();
  ctx.selection.apply(extend ? selectRange(state, ctx.order, key) : selectOnly(key));
}

function menuAtFocused(ctx: Ctx, root: HTMLElement | null): void {
  const index = ctx.order.indexOf(ctx.focus.tabKey ?? "");
  const element = index >= 0 ? document.getElementById(ctx.optionId(index)) : null;
  if (!element || !root || !ctx.contextEnabled) return;
  const box = element.getBoundingClientRect();
  const origin = root.getBoundingClientRect();
  ctx.openMenuAt(box.left - origin.left + 16, box.bottom - origin.top);
}

type IntentRunner = { [K in KeyIntent["type"]]: (intent: Extract<KeyIntent, { type: K }>) => void };

interface KeyEnv {
  root: HTMLElement | null;
  list: HTMLElement;
  columns: number;
}

function intentRunners(ctx: Ctx, { root, list, columns }: KeyEnv): IntentRunner {
  const current = () => (ctx.focus.current === null ? -1 : ctx.order.indexOf(ctx.focus.current));
  return {
    move: (intent) => focusTo(ctx, moveIndex(current(), intent.delta, ctx.order.length), intent.extend),
    edge: (intent) => focusTo(ctx, intent.to === "first" ? 0 : ctx.order.length - 1, intent.extend),
    page: (intent) => focusTo(ctx, moveIndex(current(), intent.sign * pageStep(list) * columns, ctx.order.length), intent.extend),
    selectAll: () => ctx.selection.apply(selectAll(ctx.order)),
    clear: () => ctx.selection.apply(EMPTY_SELECTION),
    toggle: () => {
      if (ctx.focus.tabKey !== null) ctx.selection.apply(toggleKey(ctx.selection.latest(), ctx.focus.tabKey));
    },
    open: () => {
      const target = openTarget(ctx);
      if (target) ctx.open(target);
    },
    up: () => ctx.up?.(),
    history: (intent) => ctx.history.go(intent.delta),
    menu: () => menuAtFocused(ctx, root),
  };
}

/** Printable keys jump to the next entry whose name starts with the typed prefix (selects it, like Finder). */
function runTypeahead(ctx: Ctx, event: KeyboardEvent<HTMLElement>): void {
  if (!isTypeaheadKey(event)) return;
  const query = nextTypeaheadQuery(ctx.typeahead.current, event.key, event.timeStamp);
  const current = ctx.focus.current === null ? -1 : ctx.order.indexOf(ctx.focus.current);
  const index = typeaheadIndex(ctx.shown.map((entry) => entry.name), current, query);
  if (index < 0) return;
  event.preventDefault();
  focusTo(ctx, index, false);
}

function onListKeyDown(ctx: Ctx, root: HTMLElement | null, event: KeyboardEvent<HTMLElement>): void {
  if ((event.target as HTMLElement).closest("input,textarea")) return;
  // 输入法组字中的回车 / 空格 / 字母是在上屏,不是打开、勾选或跳转。
  if (isImeKeyEvent(event)) return;
  const columns = ctx.view === "icons" ? gridColumns(event.currentTarget) : 1;
  const intent = keyIntent(event, { columns, view: ctx.view });
  if (!intent) {
    runTypeahead(ctx, event);
    return;
  }
  event.preventDefault();
  // Any other key ends the typed prefix: typing after an arrow starts a fresh search.
  resetTypeahead(ctx.typeahead.current);
  const runners = intentRunners(ctx, { root, list: event.currentTarget, columns }) as Record<KeyIntent["type"], (intent: KeyIntent) => void>;
  runners[intent.type](intent);
}

/** 触屏:没有已选项时点按文件 = 桌面双击(打开);点勾选标记、已有选择、文件夹行仍是切换选择。 */
function tapOpensFile(ctx: Ctx, event: MouseEvent<HTMLElement>, entry: FileEntry): boolean {
  if (!ctx.touch || !ctx.canOpenFile || entry.kind === "dir" || ctx.selection.latest().keys.length > 0) return false;
  return !(event.target as HTMLElement).closest("[data-part='file-check']");
}

function onItemClick(ctx: Ctx, event: MouseEvent<HTMLElement>, entry: FileEntry): void {
  ctx.focus.set(entry.key, false);
  if (tapOpensFile(ctx, event, entry)) {
    ctx.open(entry);
    return;
  }
  const state = ctx.selection.latest();
  const command = event.metaKey || event.ctrlKey;
  if (ctx.touch || (command && !event.shiftKey)) ctx.selection.apply(toggleKey(state, entry.key));
  else if (event.shiftKey) ctx.selection.apply(selectRange(state, ctx.order, entry.key, command));
  else ctx.selection.apply(selectOnly(entry.key));
}

function onItemContextMenu(ctx: Ctx, root: HTMLElement | null, event: MouseEvent<HTMLElement>, entry: FileEntry): void {
  if (!ctx.contextEnabled || !root) return;
  event.preventDefault();
  if (!ctx.selection.latest().keys.includes(entry.key)) ctx.selection.apply(selectOnly(entry.key));
  ctx.focus.set(entry.key, false);
  const origin = root.getBoundingClientRect();
  ctx.openMenuAt(event.clientX - origin.left, event.clientY - origin.top);
}

export interface StableHandlers extends ItemHandlers {
  onListKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

/** Item / list handlers with a stable identity (memoised rows); they read the latest render through `ctxRef`. */
function useStableHandlers(ctxRef: RefObject<Ctx>, root: RefObject<HTMLElement | null>): StableHandlers {
  return useMemo<StableHandlers>(
    () => ({
      onListKeyDown: (event) => onListKeyDown(ctxRef.current, root.current, event),
      onItemClick: (event, entry) => onItemClick(ctxRef.current, event, entry),
      onItemDoubleClick: (entry) => {
        if (!ctxRef.current.touch) ctxRef.current.open(entry);
      },
      onItemContextMenu: (event, entry) => onItemContextMenu(ctxRef.current, root.current, event, entry),
      onItemFocus: (entry) => ctxRef.current.focus.set(entry.key, false),
      onNameTap: (event, entry) => {
        event.stopPropagation();
        ctxRef.current.open(entry);
      },
    }),
    [ctxRef, root],
  );
}

function useDerivedEntries(entries: readonly FileEntry[], query: string, sort: FileSort) {
  const shown = useMemo(() => sortEntries(filterEntries(entries, query), sort), [entries, query, sort]);
  const order = useMemo(() => shown.map((entry) => entry.key), [shown]);
  return { shown, order };
}

function useUploadPicker(props: FileBrowserProps) {
  const { onUpload, onUploadRejected, uploadLimits, disabled } = props;
  return useCallback(
    (list: FileList) => {
      if (disabled) return;
      const files = filesFromInput(list);
      const rejected = checkUploadLimits(files, uploadLimits);
      if (rejected) onUploadRejected?.(rejected.rejected);
      else if (files.length) onUpload?.(files);
    },
    [onUpload, onUploadRejected, uploadLimits, disabled],
  );
}

const LOCKED_HISTORY: FileHistory = { canBack: false, canForward: false, go: () => undefined, returning: () => false };

/** Open / up / history; while `disabled` they are inert (the toolbar shows them disabled, keys do nothing). */
function useNavigation(props: FileBrowserProps, history: FileHistory) {
  const { onNavigate, onOpenFile, parentPath, disabled } = props;
  const open = useCallback(
    (entry: FileEntry) => {
      if (disabled) return;
      if (entry.kind === "dir") onNavigate(entry.key);
      else onOpenFile?.(entry);
    },
    [disabled, onNavigate, onOpenFile],
  );
  const up = disabled || parentPath === null || parentPath === undefined ? undefined : () => onNavigate(parentPath);
  return { open, up, history: disabled ? LOCKED_HISTORY : history };
}

function useMenuPoint() {
  const [menu, setMenu] = useState<ContextPoint | null>(null);
  const openMenuAt = useCallback((x: number, y: number) => setMenu({ x, y }), []);
  const closeMenu = useCallback(() => setMenu(null), []);
  return { menu, openMenuAt, closeMenu };
}

/** Search narrowed the folder: like Finder, items that no longer match leave the selection. */
function usePruneOnFilter(query: string, order: readonly string[], selection: FileSelection): void {
  const { apply, latest } = selection;
  const orderRef = useRef(order);
  useLayoutEffect(() => {
    orderRef.current = order;
  });
  useEffect(() => {
    const state = latest();
    const next = pruneSelection(state, orderRef.current);
    if (next !== state) apply(next);
  }, [query, apply, latest]);
}

/** Entries reloaded (delete, rename, refresh): keys that disappeared leave the selection. */
function usePruneOnReload(entries: readonly FileEntry[], selection: FileSelection): void {
  const { apply, latest } = selection;
  useEffect(() => {
    const state = latest();
    const next = pruneSelection(state, entries.map((entry) => entry.key));
    if (next !== state) apply(next);
  }, [entries, apply, latest]);
}

export function useFileBrowser(props: FileBrowserProps): FileBrowserController {
  const coarse = useMediaQuery("(pointer: coarse)");
  const touch = props.touch ?? coarse;
  const [view, setView] = useViewState(props.view, props.onViewChange);
  const [sort, setSort] = useState<FileSort>(DEFAULT_FILE_SORT);
  const [query, setRawQuery] = useState("");
  // Locked: a search debounce that fires after the lock must not re-filter rows or prune the selection.
  const setQuery = useCallback((next: string) => (props.disabled ? undefined : setRawQuery(next)), [props.disabled]);
  // A folder change clears the search in the same render, so the destination's first commit is unfiltered
  // (Back / Forward scroll restoration needs its full height).
  const [queryPath, setQueryPath] = useState(props.path);
  if (queryPath !== props.path) {
    setQueryPath(props.path);
    setRawQuery("");
  }
  const { shown, order } = useDerivedEntries(props.entries, query, sort);
  const uid = useId();
  const optionId = useCallback((index: number) => `${uid}-o${index}`, [uid]);
  const selection = useFileSelection(props);
  const focus = useRovingFocus(order, optionId);
  const rawHistory = useFileHistory(props.path, props.onNavigate);
  const { open, up, history } = useNavigation(props, rawHistory);
  const { menu, openMenuAt, closeMenu } = useMenuPoint();
  const rootRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLElement | null>(null);
  const typeahead = useRef<TypeaheadState>({ query: "", at: Number.NEGATIVE_INFINITY });
  const { apply } = selection;
  const resetForPath = useCallback(() => {
    setRawQuery("");
    apply(EMPTY_SELECTION);
    closeMenu();
  }, [apply, closeMenu]);
  usePathReset(props.path, resetForPath);
  usePruneOnReload(props.entries, selection);
  usePruneOnFilter(query, order, selection);
  const pickFiles = useUploadPicker(props);

  const chosen = useMemo(() => new Set(selection.state.keys), [selection.state.keys]);
  const selectedEntries = useMemo(() => shown.filter((entry) => chosen.has(entry.key)), [shown, chosen]);
  const actions = actionStates(props.actions, selectedEntries);
  const runner = useActionRunner(selectedEntries);
  const ctx: Ctx = { touch, view, order, shown, selection, focus, history, up, open, canOpenFile: props.onOpenFile !== undefined && !props.disabled, openMenuAt, contextEnabled: hasContextActions(actions), optionId, typeahead };
  const ctxRef = useRef(ctx);
  useLayoutEffect(() => {
    ctxRef.current = ctx;
  });
  const handlers = useStableHandlers(ctxRef, rootRef);
  const allSelected = order.length > 0 && order.every((key) => chosen.has(key));
  const header: ListHeaderModel = {
    sort,
    onSort: (key) => setSort((current) => toggleSort(current, key)),
    allSelected,
    someSelected: order.some((key) => chosen.has(key)),
    onSelectAll: (checked) => apply(checked ? selectAll(order) : EMPTY_SELECTION),
  };
  return {
    touch, disabled: props.disabled ?? false, view, setView, query, setQuery, shown, history, up, actions, selection, focus, menu, closeMenu, rootRef, bodyRef, header,
    totals: selectionTotals(shown, selection.state.keys),
    returning: rawHistory.returning,
    handlers,
    optionId,
    selected: chosen,
    busyKey: runner.busyKey,
    runAction: runner.run,
    pickFiles,
  };
}
