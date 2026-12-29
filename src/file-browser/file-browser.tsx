"use client";

/**
 * FileBrowser — a Finder-like, data-source agnostic file manager surface.
 *
 * - List view (sortable name / size / modified / kind) and icon view, both `role="listbox"` with
 *   `aria-multiselectable` and a roving tab stop.
 * - Finder selection: click, Cmd/Ctrl+click toggle, Shift+click range, marquee drag on empty space, Cmd/Ctrl+A,
 *   Esc, arrows (Shift extends), Enter / double-click opens, Backspace / Cmd+Up goes up, Alt+Left / Right history.
 *   Touch (coarse pointer): check marks + select-all, tap toggles, tapping a folder name opens it.
 * - Toolbar with back / forward / up, path bar, search-in-folder, view switch, upload pickers and host actions;
 *   right-click menu with the same actions; drop zone with folder expansion.
 * - The host owns all I/O: `onNavigate`, `onUpload`, `actions[].onRun`, `onOpenFile`.
 */
import { useCallback, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type MouseEvent, type ReactNode } from "react";

import { useEscapeCapture } from "../primitives/escape-capture";
import { InlineNotice } from "../primitives/inline-notice";
import { cn } from "../primitives/description-list-classes";
import { useCompactContainer } from "../primitives/use-compact-layout";
import { useDefaultLabels } from "../use-default-labels";
import { EMPTY_SELECTION } from "./file-browser-model";
import { toast } from "../toast";
import { FILE_BROWSER_LABEL_CATALOG, formatFileLabel, uploadRejectionText, type FileBrowserLabels } from "./file-browser-labels";
import { FileContextMenu } from "./file-context-menu";
import { FileDropOverlay } from "./file-drop-overlay";
import { FileIconView } from "./file-icon-view";
import { FileListView } from "./file-list-view";
import { FileStatusBar, statusText } from "./file-status-bar";
import { FileToolbar } from "./file-toolbar";
import { useFileBrowser, type FileBrowserController } from "./use-file-browser";
import { refuseFileDrop, useFileDrop } from "./use-file-drop";
import { useMarquee, type ItemBox } from "./use-marquee";
import { FolderFade, useNavigatedOnce } from "./file-folder-fade";
import { useScrollMemory } from "./use-file-scroll";
import type { WindowFrame } from "./file-window-view";
import type { ItemsModel } from "./file-items";
import type { FileBrowserProps, FileBrowserUploadRejection } from "./types";

const tid = (testId: string | undefined, part: string) => (testId ? `${testId}-${part}` : undefined);

function dropText(props: FileBrowserProps, labels: FileBrowserLabels): string {
  const name = props.crumbs[props.crumbs.length - 1]?.label;
  return name ? formatFileLabel(labels.dropHere, { name }) : labels.dropHereRoot;
}

function BodyMessage({ c, props, labels }: { c: FileBrowserController; props: FileBrowserProps; labels: FileBrowserLabels }) {
  if (c.shown.length) return null;
  let text: ReactNode;
  if (props.loading) text = labels.loading;
  else if (c.query.trim()) text = labels.emptySearch;
  else text = props.emptyText ?? labels.empty;
  return (
    <div className="flex min-h-24 items-center justify-center px-4 py-6 text-center text-body text-ink-faint" data-test-id={tid(props.testId, "empty")}>
      {text}
    </div>
  );
}

function Notices({ props }: { props: FileBrowserProps }) {
  if (!props.error && !props.truncatedNotice) return null;
  return (
    <div className="flex flex-col gap-1 px-2 pt-2">
      {props.error ? <InlineNotice tone="error" message={props.error} testId={tid(props.testId, "error")} /> : null}
      {props.truncatedNotice ? <InlineNotice tone="warning" message={props.truncatedNotice} testId={tid(props.testId, "truncated")} /> : null}
    </div>
  );
}

function bodyStyle(height: FileBrowserProps["height"]): CSSProperties | undefined {
  return height === undefined ? undefined : { height, flex: "none" };
}

interface BodyProps {
  c: FileBrowserController;
  props: FileBrowserProps;
  labels: FileBrowserLabels;
  compact: boolean;
}

function useItemsModel(c: FileBrowserController, labels: FileBrowserLabels, compact: boolean, testId?: string): ItemsModel {
  const { handlers, optionId, touch } = c;
  const locked = c.disabled;
  const shared = useMemo(() => ({ handlers, optionId, touch, locked, compact, labels, testId }), [handlers, optionId, touch, locked, compact, labels, testId]);
  return { entries: c.shown, selected: c.selected, tabKey: c.focus.tabKey, shared, onListKeyDown: handlers.onListKeyDown };
}

/**
 * Esc inside a SlideOver / Dialog: the library's capture-phase Esc stack would close the host layer first. While the
 * item area holds focus and something is selected, the browser is the top Esc layer and Esc clears the selection.
 */
function useSelectionEscape(c: FileBrowserController) {
  const [focusIn, setFocusIn] = useState(false);
  const { selection } = c;
  useEscapeCapture(focusIn && c.selected.size > 0, () => {
    // The roving key stays: in a windowed folder it keeps the focused option mounted.
    selection.apply(EMPTY_SELECTION);
  });
  return {
    onFocus: () => setFocusIn(true),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusIn(false);
    },
  };
}

function Body({ c, props, labels, compact }: BodyProps) {
  const { selection, focus } = c;
  const bodyRef = c.bodyRef;
  const geometryRef = useRef<(() => ItemBox[]) | null>(null);
  const frame = useMemo<WindowFrame>(() => ({ bodyRef, geometryRef }), [bodyRef]);
  const navigated = useNavigatedOnce(props.path);
  const attachBody = useCallback(
    (node: HTMLElement | null) => {
      bodyRef.current = node;
    },
    [bodyRef],
  );
  const onScroll = useScrollMemory({ bodyRef, path: props.path, entries: props.entries, loading: Boolean(props.loading), returning: c.returning });
  const marquee = useMarquee({ bodyRef, enabled: !c.touch, geometry: geometryRef, currentKeys: () => selection.latest().keys, onSelect: (keys) => selection.apply({ keys, anchor: selection.latest().anchor }) });
  const drop = useFileDrop({ onUpload: props.onUpload, onUploadRejected: props.onUploadRejected, limits: props.uploadLimits, disabled: props.disabled });
  const escape = useSelectionEscape(c);
  const model = useItemsModel(c, labels, compact, props.testId);
  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    if (marquee.consumeClick()) event.stopPropagation();
  };
  const onClick = (event: MouseEvent<HTMLElement>) => {
    if (c.touch) return;
    if ((event.target as HTMLElement).closest("[data-file-key],[data-file-no-marquee]")) return;
    selection.apply(EMPTY_SELECTION);
    focus.set(null, false);
  };
  return (
    // The drop overlay sits outside the scroller, so it covers the visible viewport wherever the folder is scrolled.
    <div className="relative flex min-h-0 flex-1 flex-col" style={bodyStyle(props.height)}>
      <div
        ref={attachBody}
        className="relative min-h-0 flex-1 overflow-auto"
        aria-busy={props.loading || undefined}
        data-part="file-body"
        data-test-id={tid(props.testId, "body")}
        onClickCapture={onClickCapture}
        onClick={onClick}
        onScroll={onScroll}
        {...escape}
        {...marquee.handlers}
        {...drop.handlers}
      >
        <FolderFade key={props.path} fade={navigated}>
          {c.view === "icons" ? <FileIconView model={model} frame={frame} /> : <FileListView model={model} header={c.header} frame={frame} />}
        </FolderFade>
        <BodyMessage c={c} props={props} labels={labels} />
        {marquee.rect ? (
          <div
            aria-hidden="true"
            data-part="file-marquee"
            className="pointer-events-none absolute z-[2] rounded-sm border border-amber bg-amber/10"
            style={{ left: marquee.rect.left, top: marquee.rect.top, width: marquee.rect.width, height: marquee.rect.height }}
          />
        ) : null}
      </div>
      <FileDropOverlay open={drop.over} text={dropText(props, labels)} testId={tid(props.testId, "drop")} />
    </div>
  );
}

/** Without `onUploadRejected` the browser explains the rejection itself (error toast). */
function useRejectHandler(props: FileBrowserProps, labels: FileBrowserLabels): (reason: FileBrowserUploadRejection) => void {
  const { onUploadRejected } = props;
  return useCallback((reason: FileBrowserUploadRejection) => (onUploadRejected ? onUploadRejected(reason) : toast.error(uploadRejectionText(reason, labels))), [onUploadRejected, labels]);
}

export function FileBrowser(outer: FileBrowserProps) {
  const labels = useDefaultLabels(FILE_BROWSER_LABEL_CATALOG, outer.labels, outer.locale);
  const onUploadRejected = useRejectHandler(outer, labels);
  const props: FileBrowserProps = { ...outer, onUploadRejected };
  const c = useFileBrowser(props);
  const container = useCompactContainer();
  const compact = container.compact ?? false;
  const { rootRef, focus, closeMenu } = c;
  const measureRef = container.ref;
  const attachRoot = useCallback(
    (node: HTMLElement | null) => {
      rootRef.current = node;
      measureRef(node);
    },
    [rootRef, measureRef],
  );
  const onMenuClose = useCallback(() => {
    closeMenu();
    focus.focusNow();
  }, [closeMenu, focus]);
  return (
    <section
      ref={attachRoot}
      aria-label={labels.region}
      className={cn("relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-paper", props.height === undefined ? "h-full" : undefined, props.className)}
      data-test-id={props.testId}
      data-file-view={c.view}
      data-disabled={c.disabled || undefined}
      onDragOver={c.disabled ? refuseFileDrop : undefined}
      onDrop={c.disabled ? refuseFileDrop : undefined}
    >
      <FileToolbar
        labels={labels}
        testId={props.testId}
        compact={compact}
        disabled={c.disabled}
        canBack={c.history.canBack}
        canForward={c.history.canForward}
        onHistory={c.history.go}
        onUp={c.up}
        crumbs={props.crumbs}
        onNavigate={props.onNavigate}
        query={c.query}
        onQuery={c.setQuery}
        view={c.view}
        onView={c.setView}
        onRefresh={props.onRefresh}
        onCreateFolder={props.onCreateFolder}
        onPickFiles={props.onUpload ? c.pickFiles : undefined}
        actions={c.actions}
        busyKey={c.busyKey}
        onRunAction={c.runAction}
      />
      <Notices props={props} />
      <Body c={c} props={props} labels={labels} compact={compact} />
      <FileStatusBar text={statusText(c.totals, c.shown.length, Boolean(c.query.trim()), labels)} loading={Boolean(props.loading && c.shown.length)} labels={labels} testId={tid(props.testId, "status")} />
      <FileContextMenu point={c.menu} actions={c.actions} busyKey={c.busyKey} label={labels.more} onRun={c.runAction} onClose={onMenuClose} testId={tid(props.testId, "context")} />
    </section>
  );
}
