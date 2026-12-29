/** Host actions → toolbar buttons / menu items for the current selection (pure). */
import type { ActionMenuItem } from "../primitives/action-menu-item";
import type { FileBrowserAction, FileEntry } from "./types";

export interface ActionState {
  action: FileBrowserAction;
  /** Plain disabled (`enabled` returned false). */
  disabled: boolean;
  /** Disabled with a reason (`enabled` returned a string): still focusable, explains on click. */
  reason?: string;
}

export function actionState(action: FileBrowserAction, selection: readonly FileEntry[]): ActionState {
  const verdict = action.enabled ? action.enabled(selection) : true;
  if (typeof verdict === "string") return { action, disabled: false, reason: verdict || undefined };
  return { action, disabled: !verdict };
}

export function actionStates(actions: readonly FileBrowserAction[] | undefined, selection: readonly FileEntry[]): ActionState[] {
  return (actions ?? []).map((action) => actionState(action, selection));
}

export function isRunnable(state: ActionState): boolean {
  return !state.disabled && state.reason === undefined;
}

export interface MenuItemOptions {
  run: (action: FileBrowserAction) => void;
  icon?: (state: ActionState) => ActionMenuItem["icon"];
  testId?: string;
  busyKey?: string | null;
}

export function toMenuItem(state: ActionState, { run, icon, testId, busyKey }: MenuItemOptions): ActionMenuItem {
  return {
    key: state.action.key,
    label: state.action.label,
    icon: icon?.(state),
    danger: state.action.danger,
    disabled: state.disabled || busyKey === state.action.key,
    reason: state.reason,
    onSelect: () => run(state.action),
    testId: testId ? `${testId}-${state.action.key}` : undefined,
  };
}
