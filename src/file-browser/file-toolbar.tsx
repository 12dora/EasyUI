"use client";

/**
 * Toolbar: back / forward / up, path bar, view switch, refresh / new folder / upload pickers, host actions
 * (primary ones as buttons, the rest in "more") and search-in-folder. On narrow containers the path bar takes
 * its own line and everything except navigation, search and primary actions collapses into "more".
 */
import { useEffect, useRef, type ReactNode, type RefObject } from "react";

import { Icon } from "../icons/icon";
import type { IconGlyph } from "../icons/glyphs";
import { ActionMenu } from "../primitives/action-menu-core";
import type { ActionMenuItem } from "../primitives/action-menu-item";
import { Button } from "../primitives/button";
import { cn } from "../primitives/description-list-classes";
import { SearchInput } from "../primitives/search-input";
import { SegmentedToggle } from "../primitives/segmented-toggle";
import { toMenuItem, type ActionState } from "./file-actions";
import type { FileBrowserLabels } from "./file-browser-labels";
import { FilePathBar } from "./file-path-bar";
import type { FileBrowserAction, FileBrowserCrumb, FileBrowserView } from "./types";

export interface FileToolbarProps {
  labels: FileBrowserLabels;
  testId?: string;
  compact: boolean;
  /** Locked panel: path bar, refresh, view switch, upload pickers and search are disabled (back / forward / up arrive disabled already). */
  disabled: boolean;
  canBack: boolean;
  canForward: boolean;
  onHistory: (delta: -1 | 1) => void;
  onUp?: () => void;
  crumbs: readonly FileBrowserCrumb[];
  onNavigate: (path: string) => void;
  query: string;
  onQuery: (query: string) => void;
  view: FileBrowserView;
  onView: (view: FileBrowserView) => void;
  onRefresh?: () => void;
  onCreateFolder?: () => void;
  onPickFiles?: (files: FileList, folder: boolean) => void;
  actions: readonly ActionState[];
  busyKey: string | null;
  onRunAction: (action: FileBrowserAction) => void;
}

const tid = (testId: string | undefined, part: string) => (testId ? `${testId}-${part}` : undefined);

function NavButton({ glyph, label, onClick, disabled, testId }: { glyph: IconGlyph; label: string; onClick: () => void; disabled: boolean; testId?: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" iconOnly aria-label={label} title={label} disabled={disabled} onClick={onClick} testId={testId}>
      <Icon glyph={glyph} size={14} />
    </Button>
  );
}

function ToolButton({ glyph, label, onClick, disabled, testId }: { glyph: IconGlyph; label: string; onClick: () => void; disabled?: boolean; testId?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick} testId={testId}>
      <Icon glyph={glyph} size={14} />
      {label}
    </Button>
  );
}

/** Hidden `<input type=file>`; the folder one gets `webkitdirectory` (not in React's typings). */
function HiddenPicker({ folder, inputRef, onPick, testId }: { folder: boolean; inputRef: RefObject<HTMLInputElement | null>; onPick: (files: FileList, folder: boolean) => void; testId?: string }) {
  useEffect(() => {
    if (folder) inputRef.current?.setAttribute("webkitdirectory", "");
  }, [folder, inputRef]);
  return (
    <input
      ref={inputRef}
      type="file"
      multiple
      hidden
      tabIndex={-1}
      data-test-id={testId}
      onChange={(event) => {
        const input = event.currentTarget;
        if (input.files?.length) onPick(input.files, folder);
        input.value = "";
      }}
    />
  );
}

interface ToolEntry {
  key: string;
  glyph: IconGlyph;
  label: string;
  run: () => void;
  disabled?: boolean;
}

function toolEntries(props: FileToolbarProps, pick: (folder: boolean) => void): ToolEntry[] {
  const { labels } = props;
  const tools: ToolEntry[] = [];
  if (props.onRefresh) tools.push({ key: "refresh", glyph: "refresh", label: labels.refresh, run: props.onRefresh, disabled: props.disabled });
  if (props.onCreateFolder) tools.push({ key: "create-folder", glyph: "folderPlus", label: labels.createFolder, run: props.onCreateFolder });
  if (props.onPickFiles) {
    tools.push({ key: "upload-files", glyph: "upload", label: labels.uploadFiles, run: () => pick(false), disabled: props.disabled });
    tools.push({ key: "upload-folder", glyph: "folder", label: labels.uploadFolder, run: () => pick(true), disabled: props.disabled });
  }
  return tools;
}

function ActionButton({ state, busy, onRun, testId }: { state: ActionState; busy: boolean; onRun: (action: FileBrowserAction) => void; testId?: string }) {
  const { action } = state;
  return (
    <Button
      type="button"
      variant={action.danger ? "ghost-danger" : "outline"}
      size="sm"
      disabled={state.disabled}
      blockedReason={state.reason}
      busy={busy}
      onClick={() => onRun(action)}
      testId={testId}
    >
      {action.icon ? <Icon glyph={action.icon} size={14} /> : null}
      {action.label}
    </Button>
  );
}

function MoreMenu({ props, tools }: { props: FileToolbarProps; tools: readonly ToolEntry[] }) {
  const secondary = props.actions.filter((state) => !state.action.primary);
  const icon = (state: ActionState): ReactNode => (state.action.icon ? <Icon glyph={state.action.icon} size={14} /> : undefined);
  const items: ActionMenuItem[] = [
    ...tools.map((tool) => ({ key: tool.key, label: tool.label, icon: <Icon glyph={tool.glyph} size={14} />, onSelect: tool.run, disabled: tool.disabled, testId: tid(props.testId, `more-${tool.key}`) })),
    ...secondary.map((state) => toMenuItem(state, { run: props.onRunAction, icon, testId: tid(props.testId, "more"), busyKey: props.busyKey })),
  ];
  if (!items.length) return null;
  return <ActionMenu items={items} labels={{ more: props.labels.more }} size="sm" variant="ghost" testId={tid(props.testId, "more")} />;
}

function ViewSwitch({ props }: { props: FileToolbarProps }) {
  const { labels } = props;
  return (
    <SegmentedToggle<FileBrowserView>
      value={props.view}
      options={[
        { value: "list", label: labels.viewList },
        { value: "icons", label: labels.viewIcons },
      ]}
      onChange={props.onView}
      aria-label={labels.viewToggle}
      size="sm"
      disabled={props.disabled}
      testId={tid(props.testId, "view")}
    />
  );
}

export function FileToolbar(props: FileToolbarProps) {
  const { labels, testId, compact } = props;
  const filesRef = useRef<HTMLInputElement | null>(null);
  const folderRef = useRef<HTMLInputElement | null>(null);
  const tools = toolEntries(props, (folder) => (folder ? folderRef : filesRef).current?.click());
  const primary = props.actions.filter((state) => state.action.primary);
  return (
    <div className={"flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-hairline px-2 py-1"} data-test-id={tid(testId, "toolbar")}>
      <div className="flex items-center">
        <NavButton glyph="arrowLeft" label={labels.back} disabled={!props.canBack} onClick={() => props.onHistory(-1)} testId={tid(testId, "back")} />
        <NavButton glyph="arrowRight" label={labels.forward} disabled={!props.canForward} onClick={() => props.onHistory(1)} testId={tid(testId, "forward")} />
        <NavButton glyph="arrowUp" label={labels.up} disabled={!props.onUp} onClick={() => props.onUp?.()} testId={tid(testId, "up")} />
      </div>
      <div className={cn("flex min-w-0", compact ? "order-last basis-full" : "flex-1")}>
        <FilePathBar crumbs={props.crumbs} onNavigate={props.onNavigate} label={labels.pathBar} disabled={props.disabled} testId={tid(testId, "path")} />
      </div>
      <div className={cn("flex flex-wrap items-center gap-1", compact ? "flex-1 justify-end" : undefined)}>
        {compact ? null : tools.map((tool) => <ToolButton key={tool.key} glyph={tool.glyph} label={tool.label} onClick={tool.run} disabled={tool.disabled} testId={tid(testId, tool.key)} />)}
        {primary.map((state) => (
          <ActionButton key={state.action.key} state={state} busy={props.busyKey === state.action.key} onRun={props.onRunAction} testId={tid(testId, `action-${state.action.key}`)} />
        ))}
        <MoreMenu props={props} tools={compact ? tools : []} />
        <ViewSwitch props={props} />
        {/* Remounted on lock / unlock: drops a pending debounce and resets the draft to the applied query. */}
        <SearchInput key={props.disabled ? "locked" : "open"} value={props.query} onChange={props.onQuery} debounceMs={150} placeholder={labels.search} labels={{ search: labels.search }} size="sm" width={compact ? 144 : 192} submitButton={false} disabled={props.disabled} testId={tid(testId, "search")} />
      </div>
      {props.onPickFiles ? (
        <>
          <HiddenPicker folder={false} inputRef={filesRef} onPick={props.onPickFiles} testId={tid(testId, "pick-files")} />
          <HiddenPicker folder inputRef={folderRef} onPick={props.onPickFiles} testId={tid(testId, "pick-folder")} />
        </>
      ) : null}
    </div>
  );
}
