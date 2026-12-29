"use client";

/**
 * Right-click / Shift+F10 menu: an ActionMenu opened programmatically, anchored to an invisible point placed
 * where the pointer was (or at the focused item for the keyboard).
 */
import { Icon } from "../icons/icon";
import { ActionMenu } from "../primitives/action-menu-core";
import { toMenuItem, type ActionState } from "./file-actions";
import type { FileBrowserAction } from "./types";

export interface ContextPoint {
  x: number;
  y: number;
}

export interface FileContextMenuProps {
  point: ContextPoint | null;
  actions: readonly ActionState[];
  busyKey: string | null;
  label: string;
  onRun: (action: FileBrowserAction) => void;
  onClose: () => void;
  testId?: string;
}

export function FileContextMenu({ point, actions, busyKey, label, onRun, onClose, testId }: FileContextMenuProps) {
  const items = actions
    .filter((state) => state.action.context !== false)
    .map((state) =>
      toMenuItem(state, {
        run: onRun,
        icon: (s) => (s.action.icon ? <Icon glyph={s.action.icon} size={14} /> : undefined),
        testId: testId ? `${testId}-item` : undefined,
        busyKey,
      }),
    );
  if (!point || !items.length) return null;
  return (
    <ActionMenu
      items={items}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      placement="bottom-start"
      testId={testId}
      renderTrigger={({ ref, props }) => (
        <span ref={ref} id={props.id} className="sr-only" style={{ left: point.x, top: point.y }}>
          {label}
        </span>
      )}
    />
  );
}

/** Context actions available at all (the menu is skipped, and the browser menu kept, when there are none). */
export function hasContextActions(actions: readonly ActionState[]): boolean {
  return actions.some((state) => state.action.context !== false);
}
