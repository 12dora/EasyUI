"use client";

/**
 * HairlineGrid — antd Table dressed as the enterprise surfaces' original
 * hand-rolled hairline tables (12px text, 8px cell padding, transparent
 * header, hairline row separators, no hover tint, plain-text empty state).
 *
 * Internal to src/enterprise — not exported from any barrel. The contract is
 * **visual parity** with the previous raw `<table>` implementation: any
 * styling change here must be deliberate, never an antd default leaking
 * through. Requires antd ≥ 6.5 (the package's optional peer becomes required
 * for hosts that render the enterprise surfaces using it).
 */
import { ConfigProvider, Table } from "antd";
import type { TableProps } from "antd";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

import { useCardLayout } from "../primitives/card-context";
import { FONT, TYPE_SCALE } from "../tokens-base";
import { measureSafeComponents } from "../table/table-measure";

/**
 * Colours are CSS variables, not resolved hex: these component tokens land in
 * plain CSS declarations (antd derives nothing from them), so `rgb(var(--x))`
 * follows the active appearance (preset / accent / dark) without a React
 * re-render. Body text colour is not set here at all — it inherits
 * `colorText` from the app-level `EasyAntdConfig`.
 */
const INK_FAINT = "rgb(var(--ink-faint))";
const HAIRLINE = "rgb(var(--hairline))"; // header bottom border
const HAIRLINE_SOFT = "rgb(var(--hairline-soft))"; // row separators
/** 12px = 字号档 caption(`--text-size-caption`)。 */
const GRID_FONT_SIZE = TYPE_SCALE.caption.size;

export interface HairlineGridProps<RecordType extends object>
  extends Pick<
    TableProps<RecordType>,
    "columns" | "dataSource" | "rowKey" | "showHeader" | "className" | "style"
  > {
  /** Empty-state copy; rendered like the previous `<p class="p-4 text-center text-ink-faint">` block. */
  empty: ReactNode;
  /**
   * Pin the header row to the top of the caller's fixed-height scroll viewport.
   * CSS `position: sticky` only takes effect on `<th>`/`<td>`, never on the
   * `<tr>` around them, and the header row is owned by antd — so callers cannot
   * reach those cells from the outside. Columns keep their own `onHeaderCell`
   * (e.g. `hairlineHeaderCell`); STICKY_HEADER_CELL is merged over its style.
   *
   * Pass it only while the list has rows: an uncapped empty state has nothing
   * to stick to, and a sticky cell there is dead weight.
   */
  stickyHeader?: boolean;
}

/** antd 测宽行里的表头副本不带 testId / 可交互部件(见 table/table-measure);常量,避免每次渲染换身份。 */
const GRID_COMPONENTS = measureSafeComponents<object>();

type HeaderCellFn = (...args: never[]) => HTMLAttributes<HTMLElement>;

/**
 * Inline style, deliberately — **not** a `sticky top-0 z-10 bg-paper` utility
 * class. antd ships `.ant-table-wrapper .ant-table-thead >tr>th` — two classes
 * plus two element selectors (0-2-2) — which sets `position: relative` and a
 * `background` of its own; a utility class on the same cell is 0-1-0 and loses
 * the cascade outright, so the header silently scrolls away with antd's own
 * styling. The `style` attribute is not part of that contest: it outranks every
 * stylesheet rule short of `!important`, and antd marks none of these
 * `!important`.
 *
 * The background must be opaque or body rows scroll through the pinned row —
 * the ConfigProvider below sets `headerBg: "transparent"` for the unpinned
 * case; `stickyHeaderBackground` picks the token of the surrounding surface.
 */
const STICKY_HEADER_CELL: CSSProperties = {
  position: "sticky",
  top: 0,
  zIndex: 10,
};

/**
 * The pinned row's opaque fill must match the surface the grid sits on: the
 * card (`--paper`) inside a `Card`, the gray workspace (`--paper-deep`)
 * otherwise — a paper strip on the workspace reads as a white band.
 */
export function stickyHeaderBackground(inCard: boolean): string {
  return inCard ? "rgb(var(--paper))" : "rgb(var(--paper-deep))";
}

/**
 * The raw tables drew a stronger hairline under the header row than between
 * body rows; antd only has one `borderColor`, so header cells override it
 * inline. Spread into every column: `onHeaderCell: hairlineHeaderCell`.
 */
export function hairlineHeaderCell() {
  return { style: { borderBottomColor: HAIRLINE } };
}

export function HairlineGrid<RecordType extends object>({
  empty,
  stickyHeader,
  columns,
  ...tableProps
}: HairlineGridProps<RecordType>) {
  const { inCard, phoneSurface } = useCardLayout();
  const stickyCell: CSSProperties = { ...STICKY_HEADER_CELL, background: stickyHeaderBackground(inCard && phoneSurface !== "plain") };
  const mergedColumns = stickyHeader && columns
    ? columns.map((column) => {
        const existing = (column as { onHeaderCell?: HeaderCellFn }).onHeaderCell;
        return {
          ...column,
          onHeaderCell: (...args: never[]) => {
            const base = existing ? existing(...args) : {};
            // Column style first: `hairlineHeaderCell`'s borderBottomColor survives.
            return { ...base, style: { ...base.style, ...stickyCell } };
          },
        };
      }) as typeof columns
    : columns;
  return (
    // Geometry-only nested provider: no colour token, no `cssVar` of its own —
    // text colour and the cssVar setup inherit from the app's EasyAntdConfig.
    <ConfigProvider
      theme={{
        token: {
          // Follow the host page font (theme.css) instead of antd's stack.
          fontFamily: FONT.sans,
          fontSize: GRID_FONT_SIZE,
          // Raw <th> rendered browser-bold (700); antd headers default to 600.
          fontWeightStrong: 700,
        },
        components: {
          Table: {
            colorBgContainer: "transparent",
            headerBg: "transparent",
            headerColor: INK_FAINT,
            headerSplitColor: "transparent",
            borderColor: HAIRLINE_SOFT,
            rowHoverBg: "transparent",
            cellPaddingBlock: 8,
            cellPaddingInline: 8,
            headerBorderRadius: 0,
            cellFontSize: GRID_FONT_SIZE,
          },
        },
      }}
    >
      <Table<RecordType>
        {...tableProps}
        components={GRID_COMPONENTS as TableProps<RecordType>["components"]}
        columns={mergedColumns}
        pagination={false}
        locale={{ emptyText: <p className="p-4 text-center text-ink-faint">{empty}</p> }}
      />
    </ConfigProvider>
  );
}
