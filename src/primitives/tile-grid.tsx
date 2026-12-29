import type { CSSProperties, ReactNode } from "react";

/**
 * 小块网格(`TileGrid` + `Tile`):一排小块(材料清单、环节状态、小指标……),同一行的小块一样高,
 * 每块都是固定三格 —— 标题 / 状态 / 动作 —— 同一排里各块的三格上下对齐;没有动作的块动作格照样留出一行的高度,不比别的块矮。
 * 通用原件,不带任何业务场景;内容(文字、徽标、行内链接按钮)由宿主放进三格。
 *
 * 版式:
 * - 网格按 `minTileWidth`(缺省 `10rem`)自动分列、放不下就换行(`repeat(auto-fit, minmax(…, 1fr))`),列缝行缝 = 卡片统一缝 `--ui-gap-lg`。
 *   同一行的块拉成同高(网格 `align-items: stretch`);各行高度取各自最高的块(不同行之间不强求等高:块的三格是行轨道,
 *   行行等高会把三条轨道都撑成最高那格,反而多出空白)。
 * - 每块占网格的 3 条行轨道并用 `subgrid` 把自己的三格对到这三条轨道上:标题折成两行时,同一排其他块的状态格、动作格仍在同一水平线上。
 *   浏览器不认 `subgrid` 时退回纵向弹性排列(块仍同高、动作格贴底,三格对齐退化为各块自己排)。
 * - 三格的最小高度 = 紧凑行高 `--ui-compact-row-h`(1.5rem = 24px,同 xs 行内链接按钮),格内垂直居中:文字、`Badge`(盒高 20px)
 *   与 xs 链接按钮在同一条基线上,内容空时格子也不塌。文字格的行高同取这个值,折行时按它递增。
 *
 * 语义:根 `role="list"`、每块 `role="listitem"`(读屏念「列表,共 n 项」)。
 *
 * 测试钩子:根 `data-part="tile-grid"`,块 `data-part="tile"`,三格 `tile-title` / `tile-status` / `tile-action`;巡检(几何审计 `tile-grid-equal-height`)
 * 自动找所有 `data-part="tile-grid"`,量同一行相邻块的高度差,宿主无需登记。
 * `testId`:根 `testId`(在网格上);块 `testId`(在块上)。
 */
export interface TileGridProps {
  children: ReactNode;
  /** 单块最窄宽度(CSS 长度,缺省 `10rem`);网格按它自动分列,窄屏逐行换列、最后一列整宽。 */
  minTileWidth?: string;
  className?: string;
  testId?: string;
}

export interface TileProps {
  /** 标题格:名称等文字(可带淡色附注)。 */
  title: ReactNode;
  /** 状态格:状态文字或徽标;缺省空格(照样占一行)。 */
  status?: ReactNode;
  /** 动作格:行内链接按钮等;缺省空格(照样留一行控件高度,块不因没有动作而矮)。 */
  action?: ReactNode;
  className?: string;
  testId?: string;
}

/** 紧凑行:最小高度与行高都取 `--ui-compact-row-h`(缺省 1.5rem 兜底给没引 theme.css 的宿主),格内居中。完整字面量,Tailwind 才扫得到。 */
const ROW_CLASS = "flex min-h-[var(--ui-compact-row-h,1.5rem)] min-w-0 flex-wrap items-center gap-x-1.5 leading-[var(--ui-compact-row-h,1.5rem)]";

const GRID_CLASS =
  "grid min-w-0 gap-[var(--ui-gap-lg,8px)] grid-cols-[repeat(auto-fit,minmax(min(100%,var(--eui-tile-min,10rem)),1fr))]";

/** 块:弹性纵排兜底;认 `subgrid` 的浏览器里占 3 条行轨道、三格各落一条。 */
const TILE_CLASS =
  "flex min-w-0 flex-col rounded-md border border-hairline px-2 py-1 text-caption supports-[grid-template-rows:subgrid]:row-span-3 supports-[grid-template-rows:subgrid]:grid supports-[grid-template-rows:subgrid]:grid-rows-subgrid supports-[grid-template-rows:subgrid]:gap-y-0";

export function TileGrid({ children, minTileWidth, className = "", testId }: TileGridProps) {
  const style = minTileWidth === undefined ? undefined : ({ "--eui-tile-min": minTileWidth } as CSSProperties);
  return (
    <div
      data-part="tile-grid"
      role="list"
      data-test-id={testId}
      className={`${GRID_CLASS} ${className}`.trim()}
      style={style}
    >
      {children}
    </div>
  );
}

export function Tile({ title, status, action, className = "", testId }: TileProps) {
  return (
    <div role="listitem" data-part="tile" data-test-id={testId} className={`${TILE_CLASS} ${className}`.trim()}>
      <div data-part="tile-title" className={`${ROW_CLASS} text-ink`}>
        {title}
      </div>
      <div data-part="tile-status" className={ROW_CLASS}>
        {status}
      </div>
      <div data-part="tile-action" className={`${ROW_CLASS} mt-auto`}>
        {action}
      </div>
    </div>
  );
}
