"use client";

/**
 * 树形 / 可展开行的默认展开箭头 —— `DataTable` 的表格形态与手机卡片形态共用同一个字形(全库一份实现)。
 *
 * 宿主只给 `expandable`(受控的 `expandedRowKeys` + `onExpand`,懒加载子行时把 `children`
 * 先给成空数组),不给 `expandIcon` 时就用这里的 EasyUI 箭头(给了 `rowExpandable` 时,判为假的行
 * 只画占位 —— antd 树形模式把 `children: []` 也当可展开,叶子行要靠它区分):
 * 收起朝右,展开顺时针转 90°,`--duration-fast` 过渡,减少动态时直接切换。
 * 读屏名字来自 `labels.expandRow` / `labels.collapseRow`(EasyUI 不写死文案)。
 *
 * 版式(悬挂缩进):rc-table 把缩进 span、箭头和首列内容平铺在同一个 td 里。箭头 / 占位
 * 浮动在左,首列内容由 `withExpandCellContent`(data-table-expand-cell.tsx)包进一个
 * `flow-root` 容器 —— 容器自成 BFC,整块让在浮动右边,长名字折行后各行仍与第一行左对齐。
 */

import type { ExpandableConfig } from "antd/es/table/interface";
import type { MouseEvent } from "react";
import { Icon } from "../icons/icon";

/** 展开 / 收起按钮的读屏文案;不给就只靠 `aria-expanded` 表达状态。 */
export interface ExpandLabels {
  expandRow?: string;
  collapseRow?: string;
}

type ExpandIconProps<T> = Parameters<NonNullable<ExpandableConfig<T>["expandIcon"]>>[0];

const CHEVRON_MOTION =
  "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";

/** 16px 右向箭头(Icon 标准档);`open` 时转 90° 朝下。外层按钮 24px,箭头四周各留 4px 的点击余量。 */
export function ExpandChevron({ open }: { open: boolean }) {
  return (
    <span className={`inline-flex ${CHEVRON_MOTION} ${open ? "rotate-90" : "rotate-0"}`} data-part="expand-chevron" aria-hidden="true">
      <Icon glyph="chevronRight" size={16} />
    </span>
  );
}

export function expandLabelOf(labels: ExpandLabels | undefined, open: boolean): string | undefined {
  return open ? labels?.collapseRow : labels?.expandRow;
}

/**
 * 按行给展开开关起读屏名字(`expanded` = 当前已展开)。展开列里箭头与名称分处两格,只念「展开」听不出是哪一行;
 * 库里不写文案,宿主自己拼,例如 `(row, open) => (open ? "收起 " : "展开 ") + row.name`。
 */
export type ExpandToggleLabel<T> = (record: T, expanded: boolean) => string;

/** 展开箭头的读屏文案:固定的 展开 / 收起,外加可选的按行函数(给了就优先)。 */
export interface ExpandIconLabels<T> extends ExpandLabels {
  toggleLabel?: ExpandToggleLabel<T>;
}

/**
 * 展开按钮:24px 方块里放 16px 箭头(细指针下的可视按钮);粗指针由 `easy-hit` 把命中区补到 44px。
 * 展开列里整格都是点击区(见 data-table-expand-column 的 `onCell`),这里的方块只是视觉与聚焦环。
 */
const ICON_BUTTON =
  "easy-hit inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint " +
  "transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-2 focus-visible:outline-[rgb(var(--amber))] outline-none " +
  "motion-reduce:transition-none";

/**
 * 表格形态里箭头 / 占位的几何:24px 方块浮在内容起始侧,与内容隔 4px(箭头与文字的视觉间距仍是 8px);
 * 上下外边距各 (行高 − 24px) / 2(行高小于 24px 时为负),方块与首行文字垂直居中,又不把行撑高(紧凑 / 标准 / 宽松三档都成立)。
 * 不认 `lh` 单位的旧浏览器(Safari < 16.4 等)整条声明会被丢掉,所以先给固定 -1px(`-my-px`)
 * (标准档 22px 行高的居中值),支持 `lh` 时再用算式覆盖。
 */
const ICON_CENTER = "-my-px supports-[margin-top:1lh]:my-[calc((1lh_-_1.5rem)/2)]";
const TABLE_ICON_BOX = `float-start me-1 ${ICON_CENTER}`;
/**
 * 展开列(`expandPlacement="column"`)里的箭头:独占窄列,不浮动、不留端侧间距,列宽正好是 24px 按钮 + 两侧各 4px 内边距。
 * 保持行内盒(按钮本身是 inline-flex),`align-top` + 同一算式的上边距,与首行文字垂直居中。
 */
const COLUMN_ICON_BOX = `align-top ${ICON_CENTER}`;

/** 箭头所在的版式:`"inline"` 与首列内容同格(默认);`"column"` 独占展开列。 */
export type TableExpandIconVariant = "inline" | "column";

export interface TableExpandIconProps<T> extends ExpandIconProps<T> {
  /** 固定的 展开 / 收起;也可以带按行函数 `toggleLabel`(优先级低于 `expandToggleLabel`)。 */
  labels?: ExpandIconLabels<T>;
  /** 按行的读屏名字(与 `DataTable` 同名);给了就压过 `labels`(inline 与 column 两种版式都用)。 */
  expandToggleLabel?: ExpandToggleLabel<T>;
  /**
   * 叶子行是否画等宽占位(默认 `true`):同一张表里有父行时,叶子行的首列文字才与父行对齐。
   * 一般不用传:平铺数据上 EasyUI 箭头整个被拿掉(`withoutIdleExpandIcon`),表格不进树形模式;
   * 宿主自己拼 antd Table、又想在树形模式里不留占位时才传 `false`。
   */
  gutter?: boolean;
  /**
   * 默认 `"inline"`:浮在首列内容起始侧、与内容隔 4px。`"column"`:展开列里用,不浮动、没有端侧间距,
   * 列宽恰好是 `EXPAND_COLUMN_WIDTH`(与勾选列同宽),整格可点。`withExpandColumn` 会自动传。
   */
  variant?: TableExpandIconVariant;
  /** 按钮 / 叶子行占位的 `data-test-id`(宿主自己拼 antd Table 时按行给)。 */
  testId?: string;
}

/**
 * 这一行画开关还是占位:antd 给的 `expandable` 再过一道宿主的判定(`rowExpandable`)。
 * 树形模式下 antd 只看 `children` 字段是否为真,`children: []` 的叶子行也算可展开,开关点了什么都不发生;
 * EasyUI 箭头(默认补的、展开列版式)统一走这里,叶子行一律落到占位。
 */
export function iconRowExpandable<T>(props: Pick<ExpandIconProps<T>, "expandable" | "record">, rowExpandable: ((record: T) => boolean) | undefined): boolean {
  return Boolean(props.expandable) && (!rowExpandable || rowExpandable(props.record));
}

/** 按行函数优先(`expandToggleLabel` → `labels.toggleLabel`),否则固定的 展开 / 收起。 */
function iconLabelOf<T>(props: TableExpandIconProps<T>): string | undefined {
  const perRow = props.expandToggleLabel ?? props.labels?.toggleLabel;
  return perRow ? perRow(props.record, props.expanded) : expandLabelOf(props.labels, props.expanded);
}

/** 表格形态的展开箭头;叶子行给等宽占位(`gutter={false}` 时什么都不画)。 */
export function TableExpandIcon<T>(props: TableExpandIconProps<T>) {
  const { expanded, expandable, record, onExpand, gutter = true, variant = "inline", testId } = props;
  const box = variant === "column" ? COLUMN_ICON_BOX : TABLE_ICON_BOX;
  if (!expandable) {
    return gutter ? <span className={`${box} ${variant === "column" ? "inline-block" : "block"} h-6 w-6`} data-part="expand-placeholder" data-test-id={testId} aria-hidden="true" /> : null;
  }
  return (
    <button
      type="button"
      aria-label={iconLabelOf(props)}
      aria-expanded={expanded}
      className={`${box} ${ICON_BUTTON}`}
      data-part="expand-toggle"
      data-test-id={testId}
      onClick={(event: MouseEvent<HTMLElement>) => {
        // 箭头自己就是开关入口;冒泡到行上(宿主 onRow 整行点击)会开了又关。
        event.stopPropagation();
        onExpand(record, event);
      }}
    >
      <ExpandChevron open={expanded} />
    </button>
  );
}

/** 卡片形态的展开开关:放在标题行最前面,点它不触发卡片 / 行上的其他点击。`label`(按行算好的名字)给了就压过 `labels`;`testId` 按行给。 */
export function CardExpandToggle({ open, onToggle, labels, label, testId }: { open: boolean; onToggle: () => void; labels?: ExpandLabels; label?: string; testId?: string }) {
  return (
    <button
      type="button"
      aria-label={label ?? expandLabelOf(labels, open)}
      aria-expanded={open}
      className={`mt-0.5 ${ICON_BUTTON}`}
      data-part="expand-toggle"
      data-test-id={testId}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <ExpandChevron open={open} />
    </button>
  );
}

/**
 * 按行给 EasyUI 展开箭头起 `data-test-id`(`ClientTable` / `DataTable` / `DensityTable` 的 `expandToggleTestId`)。
 * 落在 `TableExpandIcon` 的按钮上(叶子行占位同样带上),测试不必再经行容器去找 `[data-part="expand-toggle"]`。
 */
export type ExpandToggleTestId<T> = (record: T) => string;

/**
 * 给配置里的 EasyUI 箭头(默认补上的、展开列版式包过的)按行带上 `testId`:
 * 这些箭头都把 props 原样转给 `TableExpandIcon`,这里只在外面补一个 `testId`。
 * 宿主自定义 `expandIcon`、antd 自带箭头、没给函数时原样返回;包出来的箭头仍是 EasyUI 箭头。
 */
export function withExpandToggleTestId<T>(expandable: ExpandableConfig<T> | undefined, testIdOf: ExpandToggleTestId<T> | undefined): ExpandableConfig<T> | undefined {
  const icon = expandable?.expandIcon;
  if (!expandable || !testIdOf || !icon || !isEasyExpandIcon(icon)) return expandable;
  const tagged = markEasyExpandIcon<NonNullable<ExpandableConfig<T>["expandIcon"]>>((props) => icon(Object.assign({}, props, { testId: testIdOf(props.record) })));
  return { ...expandable, expandIcon: tagged };
}

/** EasyUI 自己生成的 `expandIcon`:只有它们配得上内容包装(宿主自定义的箭头可能不是浮动的)。 */
const EASY_EXPAND_ICONS = new WeakSet<object>();

/** 把一个 `expandIcon` 标成 EasyUI 箭头(浮动 24px 方块),首列内容才会被包成悬挂缩进。 */
export function markEasyExpandIcon<F extends object>(icon: F): F {
  EASY_EXPAND_ICONS.add(icon);
  return icon;
}

export function isEasyExpandIcon(icon: unknown): boolean {
  return typeof icon === "function" && EASY_EXPAND_ICONS.has(icon);
}

/**
 * 当前数据里有没有树形父行(顶层行带真值的 `children` / `childrenColumnName`,空数组也算 ——
 * 与 rc-table 判定「树形模式」的口径一致;子行只可能挂在顶层父行下面,所以只看顶层)。
 */
export function hasNestedRows<T>(rows: readonly T[], childrenColumnName: string | undefined): boolean {
  const key = childrenColumnName ?? "children";
  return rows.some((row) => row !== null && typeof row === "object" && Boolean((row as Record<string, unknown>)[key]));
}

/**
 * 当前数据没有树形父行时,把 EasyUI 箭头从配置里拿掉(宿主自定义箭头、`expandedRowRender` 不动)。
 *
 * antd 只要拿到 `expandIcon` 就无条件进入树形模式(`__PARENT_RENDER_ICON__`),每行首列都多出
 * 缩进 span + 24px 占位;拿掉后 rc-table 按数据判定不是树形,首列与普通表格一样齐左。
 * EasyUI 箭头交给 `DataTable` / `ClientTable` / `DataTableShell`
 * 时就靠这里在平铺数据上齐左,宿主不用多传任何选项。
 *
 * 判定只有一条:`hasNestedRows`(懒加载父行给 `children: []` 也算父行,叶子行照样留占位对齐)。
 *
 * 已知限制:箭头拿掉后,宿主若在 ConfigProvider 里配了 `table.expandable.expandIcon`,antd 会用它
 * 重新进入树形模式,平铺数据上的空槽又会出现;要齐左就别在 ConfigProvider 里配全局箭头,
 * 改在各表的 `expandable.expandIcon` 上给(或不给、用 EasyUI 默认箭头)。
 */
export function withoutIdleExpandIcon<T>(expandable: ExpandableConfig<T> | undefined, nested: boolean): ExpandableConfig<T> | undefined {
  if (!expandable || nested || expandable.expandedRowRender || !isEasyExpandIcon(expandable.expandIcon)) return expandable;
  return { ...expandable, expandIcon: undefined };
}

/**
 * 宿主没给 `expandIcon` 时补上 EasyUI 箭头;没给 `expandable` 原样返回 `undefined`。
 *
 * 第三个参数是当前数据(或已经算好的 `hasNestedRows` 结果,一次渲染只扫一遍行):给了且是树形配置
 * (没有 `expandedRowRender`)而一行父行都没有时,不补箭头、也拿掉已有的 EasyUI 箭头
 * (见 `withoutIdleExpandIcon`)。不给就照旧总是补箭头。
 * `labels.toggleLabel`(按行的读屏名字)给了就压过固定的 展开 / 收起。
 */
export function withDefaultExpandIcon<T>(
  expandable: ExpandableConfig<T> | undefined,
  labels: ExpandIconLabels<T> | undefined,
  nested?: boolean | readonly T[],
): ExpandableConfig<T> | undefined {
  if (!expandable) return expandable;
  if (nested !== undefined) {
    const hasParents = typeof nested === "boolean" ? nested : hasNestedRows(nested, expandable.childrenColumnName);
    if (!hasParents && !expandable.expandedRowRender) return withoutIdleExpandIcon(expandable, false);
  }
  if (expandable.expandIcon) return expandable;
  // 明细行表的宿主关掉了箭头(整行点击 / 外部按钮展开):不补。
  if (expandable.expandedRowRender && expandable.showExpandColumn === false) return expandable;
  // 树形行与明细行(`expandedRowRender`)一样,箭头与首个数据格的文字同格(明细行见 data-table-expand-row):
  // 浮动 + 首行居中的上边距。`rowExpandable` 为假的行(含 `children: []` 的叶子行)画占位,不画点了没反应的开关。
  const { rowExpandable } = expandable;
  const expandIcon = markEasyExpandIcon((props: ExpandIconProps<T>) => (
    <TableExpandIcon<T> {...props} expandable={iconRowExpandable(props, rowExpandable)} labels={labels} />
  ));
  return { ...expandable, expandIcon };
}
