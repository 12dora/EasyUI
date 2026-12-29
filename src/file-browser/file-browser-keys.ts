/**
 * Keyboard map of the FileBrowser item area (pure): a key event → an intent the component executes.
 *
 * Finder parity: arrows move (Shift extends), Cmd/Ctrl+A all, Esc clears, Enter / Cmd+Down opens,
 * Backspace / Cmd+Up goes up, Alt+Left / Alt+Right (and Cmd+[ / Cmd+]) walk the history.
 * Space toggles the focused item (listbox convention), Shift+F10 / ContextMenu opens the context menu.
 * PageUp / PageDown move focus by one visible page (the scroll follows the focus, not the other way round).
 */

export type KeyIntent =
  | { type: "move"; delta: number; extend: boolean }
  | { type: "edge"; to: "first" | "last"; extend: boolean }
  | { type: "page"; sign: 1 | -1; extend: boolean }
  | { type: "selectAll" }
  | { type: "clear" }
  | { type: "toggle" }
  | { type: "open" }
  | { type: "up" }
  | { type: "history"; delta: -1 | 1 }
  | { type: "menu" };

export interface KeyLike {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

export interface KeyContext {
  /** Items per row: 1 in the list view, the grid column count in the icon view. */
  columns: number;
  view: "list" | "icons";
}

type Resolver = (event: KeyLike, ctx: KeyContext, command: boolean) => KeyIntent | null;

function arrowVertical(sign: 1 | -1): Resolver {
  return (event, ctx, command) => {
    if (command) return sign < 0 ? { type: "up" } : { type: "open" };
    return { type: "move", delta: sign * Math.max(1, ctx.columns), extend: event.shiftKey };
  };
}

function arrowHorizontal(sign: 1 | -1): Resolver {
  return (event, ctx) => {
    if (event.altKey) return { type: "history", delta: sign };
    if (ctx.view !== "icons") return null;
    return { type: "move", delta: sign, extend: event.shiftKey };
  };
}

const RESOLVERS: Record<string, Resolver> = {
  ArrowDown: arrowVertical(1),
  ArrowUp: arrowVertical(-1),
  ArrowRight: arrowHorizontal(1),
  ArrowLeft: arrowHorizontal(-1),
  Home: (event) => ({ type: "edge", to: "first", extend: event.shiftKey }),
  End: (event) => ({ type: "edge", to: "last", extend: event.shiftKey }),
  PageDown: (event) => ({ type: "page", sign: 1, extend: event.shiftKey }),
  PageUp: (event) => ({ type: "page", sign: -1, extend: event.shiftKey }),
  Escape: () => ({ type: "clear" }),
  Enter: () => ({ type: "open" }),
  Backspace: () => ({ type: "up" }),
  " ": () => ({ type: "toggle" }),
  ContextMenu: () => ({ type: "menu" }),
  F10: (event) => (event.shiftKey ? { type: "menu" } : null),
  a: (_event, _ctx, command) => (command ? { type: "selectAll" } : null),
  A: (_event, _ctx, command) => (command ? { type: "selectAll" } : null),
  "[": (_event, _ctx, command) => (command ? { type: "history", delta: -1 } : null),
  "]": (_event, _ctx, command) => (command ? { type: "history", delta: 1 } : null),
};

export function keyIntent(event: KeyLike, ctx: KeyContext): KeyIntent | null {
  const resolver = Object.prototype.hasOwnProperty.call(RESOLVERS, event.key) ? RESOLVERS[event.key] : undefined;
  return resolver ? resolver(event, ctx, event.metaKey || event.ctrlKey) : null;
}

/** Typed prefix of the item area: keys within this gap accumulate (Finder / action-menu typeahead). */
export const TYPEAHEAD_RESET_MS = 500;

export interface TypeaheadState {
  query: string;
  at: number;
}

/** Appends a printable key to the running prefix (or starts a new one after the pause) and returns it. */
export function nextTypeaheadQuery(state: TypeaheadState, key: string, now: number): string {
  state.query = now - state.at > TYPEAHEAD_RESET_MS ? key : state.query + key;
  state.at = now;
  return state.query;
}

export function resetTypeahead(state: TypeaheadState): void {
  state.query = "";
  state.at = Number.NEGATIVE_INFINITY;
}
