"use client";

/**
 * 长文本列截断(`withEllipsis`):钳位做在单元格内容上,真被截断时给全文浮层。纯文本悬停 / 触屏点按出浮层、不进 Tab 序列
 * (点在文字上照常激活可点击的行);富节点用 `HoverCard`(悬停 / 聚焦 / 触屏点按)。
 * 从 `table-columns.tsx` 拆出,把该文件压到生产档 SLOC 上限以内;公开 API 仍从 `table-columns` 再导出。
 */

import { isValidElement, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { HoverCard } from "../primitives/hover-card";
import { TruncationPopover, useTruncated, type TruncationTooltip } from "../primitives/truncated-text";
import { useHoverFocusOpen } from "../primitives/use-hover-focus-open";
import { useIsPhone } from "../primitives/use-media-query";
import { DEFAULT_TABLE_DEFAULTS, useTableDefaults } from "../table-defaults";
import { CLAMP_FIT_MARK } from "./cell-controls";
import { withCellTransform } from "./cell-decorators";
import { nodeText } from "./node-text";
import type { ColumnFit } from "./width-budget";
import type { MobileColumn } from "./table-columns";

/**
 * `withEllipsis` 的按内容定宽形态:列宽由表格实测(列 `fit`,见 `MobileColumn.fit`),钳位宽跟随实际列宽。
 * 只在 `ClientTable` / `DataTable` 里生效(它们按权重定宽、定宽布局);别的表格里列没有定宽,文字不省略。
 */
export interface WithEllipsisFit {
  /** `true` 用缺省上下限,或给 `{ min, max }`(px);不接受 `false`(不要按内容定宽就传数字宽)。 */
  fit: Exclude<ColumnFit, false>;
}

/** 钳位宽:数字 = 固定 px;`"column"` = 跟随列的实际宽(`fit` 列,表格是定宽布局)。 */
type ClampWidth = number | "column";

export interface WithEllipsisOptions {
  /** 最多几行;不传跟随 `TableDefaultsProvider` 的 `ellipsisLines`,再缺省 1。题干 / 描述类传 2。 */
  lines?: 1 | 2;
}

/**
 * Long-text column (a question stem, a description, a name): clamp to `lines` lines
 * with an ellipsis, full text on hover.
 *
 * LOOK CHANGE (search: withEllipsis):不再用 antd 的 `ellipsis`。antd 把
 * `overflow:hidden; white-space:nowrap; text-overflow:ellipsis` 加在 `<td>` 上,而长文本列几乎
 * 都有 `render`,文字住在里面的子元素里,`text-overflow` 管不到它,于是被硬切、看不到省略号。
 * 现在截断做在内容元素上(`line-clamp`),真被截断时给库的全文浮层(纯文本:悬停 / 触屏点按,不加 Tab 停顿;富节点:`HoverCard`);
 * 只在 `md:` 以上钳位,手机卡片排版不受影响。
 *
 * `width` is the column's target width (other `max-content` columns can still
 * push it). Short fields should just declare an explicit px `width` instead.
 *
 * 按内容定宽:`withEllipsis(col, { fit: { max: 220 } })` —— 不写数字宽,列宽 = 本页最宽的文字(夹在上下限内,见 `MobileColumn.fit`),
 * 超出上限才省略;钳位宽跟随列的实际宽(`--cell-clamp-w: 100%`);容器放不下时这一列先往下限收窄,再不够才横向滚动。
 * 传数字的写法与以前完全相同。
 */
export function withEllipsis<T>(column: MobileColumn<T>, width: number | WithEllipsisFit, options?: WithEllipsisOptions): MobileColumn<T> {
  const fit = typeof width === "number" ? undefined : width.fit;
  const clampWidth: ClampWidth = typeof width === "number" ? width : "column";
  // 不在这里定行数:列多在 useMemo 里构造,读不到上下文;交给 ClampedCell 解析。
  const lines = options?.lines;
  // 截断是单元格管线的「外壳变换」:总在检索高亮之后执行,与 `searchColumn` 谁包谁无关。
  const clamp = (content: unknown) => {
    // 合并单元格配置(`{ children, props }`)不是可渲染的节点,原样交回 antd。
    if (isRenderedCell(content)) return content;
    // 空内容不包壳:卡片按"空单元格"把这一行藏掉,表格里也不必多一层空 span。
    if (content === null || content === undefined || content === "") return content;
    return (
      <ClampedCell width={clampWidth} lines={lines}>
        {content as ReactNode}
      </ClampedCell>
    );
  };
  // 按内容定宽的省略列带 `CLAMP_FIT_MARK`(放不下时可收窄);数字写法去掉它(重新包一个原先按内容定宽的列)。
  const sized: MobileColumn<T> & { [CLAMP_FIT_MARK]?: true } = fit === undefined ? { ...column, width: width as number } : { ...column, width: undefined, fit, [CLAMP_FIT_MARK]: true };
  if (fit === undefined) delete sized[CLAMP_FIT_MARK];
  return withCellTransform<T, MobileColumn<T>>({ ...sized, ellipsis: false }, "clamp", clamp);
}

function isRenderedCell(value: unknown): boolean {
  return typeof value === "object" && value !== null && !isValidElement(value) && !Array.isArray(value) && "children" in value;
}

/** 纯文本内容(口径见 `nodeText`,含检索高亮的 `HighlightText`):浮层只放文字,不复制高亮节点。 */
function plainText(content: unknown): string | null {
  const text = nodeText(content);
  return text ? text : null;
}

/**
 * 桌面上钳在列宽 `--cell-clamp-w` 以内;下限 `min(列宽, 4em)`:宿主把表格压窄(数字 `scroll.x`、窄容器)时,
 * 中文长文本至少一行四个字,不再被挤成一两个字一行的竖条。
 */
const CLAMP_CLASS = {
  1: "block break-words md:line-clamp-1 md:max-w-[var(--cell-clamp-w)] md:min-w-[min(var(--cell-clamp-w),4em)]",
  2: "block break-words md:line-clamp-2 md:max-w-[var(--cell-clamp-w)] md:min-w-[min(var(--cell-clamp-w),4em)]",
} as const;

interface ClampedCellProps {
  readonly width: ClampWidth;
  readonly lines: 1 | 2 | undefined;
  readonly children: ReactNode;
}

/** 钳位单元格:纯文本的浮层是文字本身,富节点是原节点。内容 / 宽度 / 行数不变时跳过重渲染。 */
const ClampedCell = memo(function ClampedCell({ width, lines: linesProp, children }: ClampedCellProps) {
  const defaults = useTableDefaults();
  const lines = linesProp ?? defaults.ellipsisLines ?? DEFAULT_TABLE_DEFAULTS.ellipsisLines;
  const style = useMemo(() => ({ "--cell-clamp-w": width === "column" ? "100%" : `${width}px` }) as CSSProperties, [width]);
  const text = plainText(children);
  if (text !== null) {
    return (
      <PlainClampedCell lines={lines} style={style} text={text}>
        {children}
      </PlainClampedCell>
    );
  }
  return (
    <RichClampedCell lines={lines} style={style}>
      {children}
    </RichClampedCell>
  );
});

interface CellParts {
  lines: 1 | 2;
  style: CSSProperties;
  children: ReactNode;
}

/**
 * 纯文本单元格(`TruncatedText focusable={false}` 的口径):真被截断且不在手机卡片里时,悬停 / 触屏点按在说明浮层里给全文;
 * 不加 `tabindex`,点在文字上的鼠标点击照常落到可点击的行(行激活认不出可聚焦的 span 才会把它当行内控件)。
 * 接线挂在文字自己身上,不找可交互祖先 —— 可点击行本身可聚焦,挂到行上会让整行悬停都弹浮层。
 */
function PlainClampedCell({ lines, style, text, children }: CellParts & { text: string }) {
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  const truncated = useTruncated(node, children);
  const phone = useIsPhone();
  const active = truncated && !phone;
  const card = useHoverFocusOpen();
  const anchorRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    anchorRef.current = node;
  }, [node]);
  const { open, hide } = card;
  // 不再截断(列被拖宽、内容变短)时关上,之后再截断不会自己弹出来。
  useEffect(() => {
    if (!active && open) hide();
  }, [active, open, hide]);
  const tooltip: TruncationTooltip = { anchorRef, open: active && open, hide, trigger: card.trigger, panel: card.panel };
  const { onPointerEnter, onPointerLeave, onPointerDown, onPointerCancel, onClick } = card.trigger;
  const handlers = active ? { onPointerEnter, onPointerLeave, onPointerDown, onPointerCancel, onClick } : {};
  return (
    <>
      <span ref={setNode} data-part="clamp-cell" data-lines={lines} data-truncated={active || undefined} className={CLAMP_CLASS[lines]} style={style} {...handlers}>
        {children}
      </span>
      <TruncationPopover tooltip={tooltip}>{text}</TruncationPopover>
    </>
  );
}

/**
 * 富节点单元格:只有真被截断(与 `TruncatedText` 同一判断,即 `useTruncated`)且不在手机卡片里(卡片不钳位)时,
 * 才给 `HoverCard` 全文浮层与 Tab 停顿;没截断时 HoverCard 拿到空内容,只渲染单元格本身。
 * 浮层的读屏说明与单元格文字相同,HoverCard 不挂 describedby、不复制节点。
 */
function RichClampedCell({ lines, style, children }: CellParts) {
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  const truncated = useTruncated(node, children);
  const phone = useIsPhone();
  return (
    <HoverCard content={truncated && !phone ? children : null}>
      <span ref={setNode} data-part="clamp-cell" data-lines={lines} className={CLAMP_CLASS[lines]} style={style}>
        {children}
      </span>
    </HoverCard>
  );
}
