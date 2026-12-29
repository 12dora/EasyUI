"use client";

import { Children, createContext, memo, useContext, useMemo, useState, type CSSProperties, type ReactNode, type Ref } from "react";

import { renderRouterLink, type RouterLinkBehavior, type RouterLinkRenderBehavior } from "../router";
import { pickLinkBehavior } from "../router/router";
import { useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { ExitCollapse } from "./exit-collapse";
import { useFlipLayout } from "./use-flip-layout";
import { useStaggerEnter } from "./use-presence-list";

import {
  ListActionsContext,
  ListRowActionsCell,
  ListRowActionsEmpty,
  useListActionsRegistry,
  type ListRowAction,
} from "./list-row-actions";
import {
  LIST_LEADING_PX,
  LIST_SIZE_CLASS,
  ListRowLeadingCell,
  type ListLeadingWidth,
  type ListRowLeading,
  type ListSize,
} from "./list-row-leading";

export type { ListRowAction, RowAction, RowActionSelectEvent } from "./list-row-actions";
export type { ListDotTone, ListLeadingWidth, ListRowLeading, ListSize } from "./list-row-leading";
export { LIST_LEADING_PX } from "./list-row-leading";

/**
 * List / ListRow —— 对齐由构造保证的列表行。
 *
 * 1. 同一列表里的行共用一条前导列:宽度由 List 按 `size × leading` 写进 `--easy-list-leading`,
 *    行不自行决定;没有前导的行也渲染一个空前导格,所以复选框 / 圆点 / 图标 / 头像 / 无前导的行,标题起点相同。
 * 2. 前导盒高度等于标题首行行盒(sm/md 20px,lg 24px),控件在首行内垂直居中,不随辅助行下沉。
 * 3. 可选内容不改变布局:辅助行、右侧内容缺省时不挪动其余格子;标题与辅助行单行截断。
 * 4. 字号只走排版 token(text-body / text-body-plus / text-caption),行高固定。
 *    右侧首行盒高 = 标题行盒:里面放 xs / sm 按钮、链接、徽标也不撑高单行行(控件居中、对称外溢,命中区不变)。
 * 前导列宽为 0 时,标题前的间距一起收起(`--easy-list-gap` = 0)。
 * 5. 动效:List 首次挂载时各行错峰入场;之后新增的行单独入场、不错峰;刷新数据(重渲染)不重播(类名锁定在元素上,不摘不重放)。
 *    `motion="none"` 或 `<MotionPolicy level="none">` 关掉;系统减少动效时恒不动。
 * 6. 重排位移(`layout`,默认关):行的集合 / 顺序变化后,其余行从旧位置平移到新位置(FLIP,只动 transform)。
 *    删除行本来就由 `exiting` 收起高度,不需要它;排序切换、置顶、插入时打开。
 */

export interface ListProps {
  /** 前导种类决定整列宽度(所有行共用);默认 `none`。 */
  leading?: ListLeadingWidth;
  /** 行间细分隔线。 */
  divided?: boolean;
  /** sm / md / lg;默认 md。 */
  size?: ListSize;
  /** 行入场、收起与位移的动效覆盖(级别 / 预设名 / 局部规格);缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 默认 false:true 时行重排 / 插入后其余行平移到新位置(state 档时长)。 */
  layout?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/** 自定义 `renderLink` 的参数;链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`)给了才出现。 */
export interface ListRowLinkArgs extends RouterLinkRenderBehavior {
  href: string;
  className: string;
  children: ReactNode;
}

/** 行链接可带链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`),省略按宿主路由缺省。 */
export interface ListRowProps extends RouterLinkBehavior {
  leading?: ListRowLeading;
  title: ReactNode;
  meta?: ReactNode;
  /**
   * 右侧首行:单行,只放文字、`Badge`、≤ 24px 的控件(`Button size="xs" | "sm"`、链接)。首行盒高 = 标题行高,
   * 控件居中、对称外溢,不撑高行;更高或多行的内容放 `trailingMeta` / `below`。
   * 内容按行内排版(文字间空格照旧);单独的图标(svg 等以底边为基线的元素)包一层 `inline-flex items-center` 再放,
   * 否则会因行内基线略偏上。`null` / `false` / `""` 视为没有(不渲染首行盒),`0` 照常显示。
   */
  trailing?: ReactNode;
  /** 右侧第二行(说明 / 时间);空值规则同 `trailing`。 */
  trailingMeta?: ReactNode;
  /** 给了整行就是链接;默认 `RouterLink`(EasyRouterProvider),`renderLink` 单独覆盖。复选框行不要再给 href。 */
  href?: string;
  renderLink?: (args: ListRowLinkArgs) => ReactNode;
  /** 没有 href 时整行作为按钮。 */
  onClick?: () => void;
  /**
   * 行右侧操作列：结构化动作列表（位于行链接 / 行按钮之外，左侧 1px 发丝分隔线配对称留白，垂直居中）。
   * 按钮一律 `size="xs"` 文字链接(强调由位置决定,没有 `variant`;`danger` → `ghost-danger`,排第一个即主动作)、单行不换行、
   * 超长标签按 12em 省略、在共享列宽里水平居中；最多露出 2 个，其余或窄宽时收进「⋯」。
   * 同一 `List` 内所有行共享最宽动作列宽（`--easy-list-actions`），无操作行自动留等宽空位以对齐 `trailing`。
   * `ListRow` 是 memo 组件：请 `useMemo` 记忆这个数组（及其中的 `onSelect`），每次渲染新建数组会让整行重渲染、操作格重测。
   * 操作格按需分包：首帧先画占位（分隔线在原位），列宽在按钮到达后定下；分包加载失败时占位里出现「重试」。
   */
  actions?: readonly ListRowAction[];
  /** 行下方整宽内容（表单、备注、进度、标签等），左缘与标题起点对齐。行内操作按钮请用 `actions`，不要放在 `below`。 */
  below?: ReactNode;
  /**
   * 置 true 时整行收起(高度 → 0 + 淡出),结束后调 `onExited`;减少动效时立即完成。
   * 宿主应同时传 `exiting` 与 `onExited`:给了任一个,行就包在收起容器里,`exiting` 从缺省直接变 true 也有动画。
   */
  exiting?: boolean;
  onExited?: () => void;
  testId?: string;
  /** 追加到根 li(不是行内链接 / 按钮)。 */
  className?: string;
  /** 合并到根 li style(入场动效变量之后)。 */
  style?: CSSProperties;
  /** React 19:ref 是普通 prop;指向根 li。 */
  ref?: Ref<HTMLLIElement>;
}

const ListSizeContext = createContext<ListSize>("md");

interface ListEnterState {
  /** List 的 motion 覆盖,行的入场与收起都按它解析。 */
  motion: MotionProp | undefined;
  spec: MotionSpec | null;
  /** List 是否处在首次挂载(决定新行错峰还是单独入场)。 */
  entry: boolean;
}

// List 之外单独使用的行没有入场动效,DOM 与以前一致;收起仍按 MotionPolicy。
const ListEnterContext = createContext<ListEnterState>({ motion: undefined, spec: null, entry: false });
const ListIndexContext = createContext(0);

const LEADING_GAP_PX = 8;

const LIST_ROW_SELECTOR = ":scope > [data-part='list-row']";

function listStyleOf(leadingWidth: number, actionsMaxWidth: number): CSSProperties {
  const vars: Record<string, string> = {
    "--easy-list-leading": `${leadingWidth}px`,
    "--easy-list-gap": `${leadingWidth > 0 ? LEADING_GAP_PX : 0}px`,
  };
  if (actionsMaxWidth > 0) vars["--easy-list-actions"] = `${actionsMaxWidth}px`;
  return vars as CSSProperties;
}

export function List({ leading = "none", divided = false, size = "md", motion, layout = false, className = "", testId, children }: ListProps) {
  const { registry, widest } = useListActionsRegistry();
  const style = listStyleOf(LIST_LEADING_PX[leading][size], widest);
  const spec = useMotion("enter", motion);
  const moveSpec = useMotion("state", motion);
  const listRef = useFlipLayout<HTMLUListElement>({ spec: layout ? moveSpec : null, selector: LIST_ROW_SELECTOR });
  const entry = useEntryOnce();
  const enterState = useMemo(() => ({ motion, spec, entry }), [motion, spec, entry]);
  return (
    <ListSizeContext.Provider value={size}>
      <ListActionsContext.Provider value={registry}>
        <ListEnterContext.Provider value={enterState}>
          <ul
            ref={listRef}
            role="list"
            className={`flex min-w-0 list-none flex-col p-0 ${divided ? "divide-y divide-hairline" : ""} ${className}`.trim()}
            style={style}
            data-part="list"
            data-size={size}
            data-leading={leading}
            data-has-actions={registry.hasActions || undefined}
            data-test-id={testId}
          >
            {/* 每个子节点套一层序号上下文(不产生 DOM),结构每次渲染都一样,不会触发重挂载;
                子节点可能是任意包装组件,不能改成给 ListRow 注入 index prop。 */}
            {Children.map(children, (child, index) => (
              <ListIndexContext.Provider value={index}>{child}</ListIndexContext.Provider>
            ))}
          </ul>
        </ListEnterContext.Provider>
      </ListActionsContext.Provider>
    </ListSizeContext.Provider>
  );
}

const ROW_GRID = "grid min-w-0 grid-cols-[var(--easy-list-leading)_minmax(0,1fr)_auto] items-start gap-x-0 text-left";
// 可交互行:悬停底色向两侧各外扩 8px(-mx-2 px-2 相互抵消,标题起点不变);<button> 不会自动撑满,单独补宽度。
const ROW_INTERACTIVE =
  "-mx-2 rounded-[var(--radius-control)] px-2 cursor-pointer text-inherit no-underline " +
  "transition-colors duration-[var(--duration-fast)] hover:bg-[rgb(var(--ink)/0.03)] " +
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[rgb(var(--amber))]";

/** 可渲染的内容:`undefined` / `null` / `false` / `""` 视为没有(条件 JSX 常见写法),`0` 照常显示。 */
function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/** 右侧列:首行盒(固定为标题行高)+ 可选说明行;两者都空时不渲染。 */
function RowTrailing({ trailing, trailingMeta, size }: { trailing: ReactNode; trailingMeta: ReactNode; size: ListSize }) {
  const scale = LIST_SIZE_CLASS[size];
  const hasMain = hasContent(trailing);
  const hasMeta = hasContent(trailingMeta);
  if (!hasMain && !hasMeta) return null;
  return (
    <span className="flex flex-col items-end whitespace-nowrap pl-3 text-right tabular-nums" data-part="list-row-trailing">
      {hasMain ? (
        // 首行盒固定为标题行高(不是最小高度),内层 leading-none 仍是行内排版(文字 / 空格照旧):
        // 纯文字与标题同一中线;xs / sm 控件(24px)把内层撑到控件高,在盒内居中、上下对称外溢,行高与纯文字行一致。
        <span className={`flex ${scale.lineBox} items-center justify-end overflow-visible ${scale.title} text-ink`} data-part="list-row-trailing-main">
          <span className="leading-none">{trailing}</span>
        </span>
      ) : null}
      {hasMeta ? (
        <span className={`${scale.meta} text-ink-faint`} data-part="list-row-trailing-meta">
          {trailingMeta}
        </span>
      ) : null}
    </span>
  );
}

function RowContent({ title, meta, trailing, trailingMeta, size }: ListRowProps & { size: ListSize }) {
  const scale = LIST_SIZE_CLASS[size];
  return (
    <>
      <span className="flex min-w-0 flex-col pl-[var(--easy-list-gap)]" data-part="list-row-content">
        {/* 标题首行盒与右侧首行同一固定行高(不是最小高度):纯文字照旧单行省略;标题里放 xs / sm 控件(24px 链接按钮)时
            在盒内居中、上下对称外溢,不撑高行 —— 同档列表的行在并排两列里才逐行对齐。 */}
        <span className={`flex ${scale.lineBox} min-w-0 items-center overflow-visible ${scale.title} text-ink`} data-part="list-row-title">
          <span className="block min-w-0 truncate">{title}</span>
        </span>
        {meta !== undefined ? (
          <span className={`block min-w-0 truncate ${scale.meta} text-ink-faint`} data-part="list-row-meta">
            {meta}
          </span>
        ) : null}
      </span>
      <RowTrailing trailing={trailing} trailingMeta={trailingMeta} size={size} />
    </>
  );
}

function RowBody(props: ListRowProps & { size: ListSize; className: string }) {
  const { href, renderLink, onClick, className } = props;
  const children = (
    <>
      <ListRowLeadingCell leading={props.leading} size={props.size} testId={props.testId} />
      <RowContent {...props} />
    </>
  );
  if (href) {
    const args: ListRowLinkArgs = { ...pickLinkBehavior(props), href, className: `${className} ${ROW_INTERACTIVE}`, children };
    if (renderLink) return <>{renderLink(args)}</>;
    return renderRouterLink(args, "list-row-link");
  }
  if (onClick) {
    return (
      <button type="button" className={`${className} ${ROW_INTERACTIVE} w-[calc(100%+1rem)] border-0 bg-transparent [font:inherit]`} onClick={onClick} data-part="list-row-button">
        {children}
      </button>
    );
  }
  return <div className={className}>{children}</div>;
}

/** 下方内容:左内边距 = 前导列 + 间距,左缘与标题对齐;下内边距 = 行内边距,不贴下一行分隔线(与行内容的间距仍是网格的下内边距)。 */
function RowBelow({ children, size, className = "" }: { children: ReactNode; size: ListSize; className?: string }) {
  return (
    <div className={`min-w-0 pl-[calc(var(--easy-list-leading)+var(--easy-list-gap))] ${LIST_SIZE_CLASS[size].below} ${className}`.trim()} data-part="list-row-below">
      {children}
    </div>
  );
}

/** 列表行:前导 | 标题 + 辅助行 | 右侧数值 + 说明;尺寸来自所在 List。 */
/** 行入场:读 List 给的规格与序号,本行首次挂载时决定并锁定(见 useStaggerEnter)。 */
function useRowEnter() {
  const { spec, entry } = useContext(ListEnterContext);
  const index = useContext(ListIndexContext);
  return useStaggerEnter({ spec, parentEntry: entry, index });
}

interface RootAttrsInput {
  collapsible: boolean;
  className: string | undefined;
  style: CSSProperties | undefined;
}

/** 根 li 的 class / style / 入场结束回调:入场类与宿主 className 叠加,宿主 style 覆盖入场变量。 */
function rootAttrs(enter: ReturnType<typeof useRowEnter>, { collapsible, className, style }: RootAttrsInput) {
  // 只有宿主声明了 exiting(含 false)或 onExited 才包收起容器,缺省 DOM 与以前完全一致。
  const base = !collapsible ? "min-w-0" : "min-w-0 data-[exiting=true]:border-transparent";
  const classes = [base, enter?.className, className].filter(Boolean).join(" ");
  return { className: classes, style: style ? { ...enter?.style, ...style } : enter?.style, onAnimationEnd: enter?.onAnimationEnd };
}

function useListMotion(): MotionProp | undefined {
  return useContext(ListEnterContext).motion;
}

/**
 * 行一旦进入「有操作」版式(本行或同列表任一行有操作)就一直保留外层两列容器:列表的「有操作」在有 / 无间切换时,
 * 行正文仍在同一位置,不被重挂载(链接焦点、行内状态不丢);整列表都没有操作时,容器退成单列,不留空操作格与列间距。
 * 从未有过操作的列表 DOM 与以前完全一致(没有 `list-row-layout` 容器)。
 */
function useActionsLayoutLatch(active: boolean): boolean {
  const [latched, setLatched] = useState(active);
  if (active && !latched) setLatched(true);
  return latched || active;
}

function RowInner({
  rowProps,
  actions,
  below,
  size,
  listHasActions,
}: {
  rowProps: ListRowProps;
  actions: readonly ListRowAction[] | undefined;
  below: ReactNode;
  size: ListSize;
  listHasActions: boolean;
}) {
  const className = `${ROW_GRID} ${LIST_SIZE_CLASS[size].row}`;
  const hasRowActions = Boolean(actions && actions.length > 0);
  const actionsColumn = hasRowActions || listHasActions;
  const layout = useActionsLayoutLatch(actionsColumn);
  if (!layout) {
    return (
      <>
        <RowBody {...rowProps} size={size} className={className} />
        {below !== undefined ? <RowBelow size={size}>{below}</RowBelow> : null}
      </>
    );
  }
  const grid = actionsColumn ? "grid-cols-[minmax(0,1fr)_var(--easy-list-actions,auto)] gap-x-3" : "grid-cols-1";
  let cell: ReactNode = null;
  if (hasRowActions && actions) cell = <ListRowActionsCell items={actions} size={size} testId={rowProps.testId} />;
  else if (actionsColumn) cell = <ListRowActionsEmpty size={size} />;
  return (
    <div className={`grid min-w-0 items-stretch ${grid}`} data-part="list-row-layout">
      <RowBody {...rowProps} size={size} className={className} />
      {cell}
      {below !== undefined ? (
        <RowBelow size={size} className="col-start-1">
          {below}
        </RowBelow>
      ) : null}
    </div>
  );
}

// memo:父级重渲染(轮询 / 计时器)时,props 未变的行(字符串标题、稳定回调)整行跳过。
export const ListRow = memo(function ListRow(props: ListRowProps) {
  const size = useContext(ListSizeContext);
  const { actions, below, exiting, onExited, className: rootClassName, style: rootStyle, ref, ...rowProps } = props;
  const listMotion = useListMotion();
  const enter = useRowEnter();
  const listHasActions = useContext(ListActionsContext).hasActions;
  const collapsible = exiting !== undefined || onExited !== undefined;
  const content = <RowInner rowProps={rowProps} actions={actions} below={below} size={size} listHasActions={listHasActions} />;
  return (
    <li
      ref={ref}
      {...rootAttrs(enter, { collapsible, className: rootClassName, style: rootStyle })}
      data-part="list-row"
      data-size={size}
      data-test-id={props.testId}
      {...(exiting ? { "data-exiting": "true" } : {})}
    >
      {!collapsible ? (
        content
      ) : (
        // 收起容器只在收起过渡中裁剪(easy-collapse-overflow-open):展开时右侧控件的焦点环 / 外溢不被裁。
        // 可交互行向两侧外扩 8px,容器同步外扩、内层补回,悬停底色与焦点框不被裁。
        <ExitCollapse exiting={exiting} onExited={onExited} motion={listMotion} className="easy-collapse-overflow-open -mx-2" innerClassName="px-2">
          {content}
        </ExitCollapse>
      )}
    </li>
  );
});
