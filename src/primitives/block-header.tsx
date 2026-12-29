"use client";

import { createContext, useContext, useState, type ReactNode, type Ref } from "react";

import { CardAction, CardTitleLink } from "./card-click";
import { CARD_HEADER_MARK } from "./card-context";
import { ControlSizeProvider } from "../control-size";
import { ContentSizedScope } from "./content-sized";
import { hasContent } from "./has-content";

/**
 * BlockHeader:全库唯一的「块标题带」—— Card 的 CardHeader、Section、FormSection(plain / card)共用同一个规格,
 * 不再有第二套、第三套头(0.34 起)。
 *
 * 结构(自上而下):
 * 1. 标题行(固定最小高度,窄时操作换到第二行靠右):[序号] [图标] 标题 [计数] [徽标] [meta] [filters] ……… [toolbar] [status] [actions]
 * 2. 说明(可选,caption,在分隔线**之上**,标题行正下方)
 * 3. 发丝分隔线(`border-hairline`;唯一规则见 `blockHeaderHasDivider`:md / lg 有正文时画线,sm 或无正文不画)
 *
 * 尺寸 → 标题字号 / 标题行最小高:
 * - sm:`text-body` 14px semibold / min-h-6,默认无分隔线(清单、KPI 小卡)
 * - md:`text-card-title` 16px semibold / min-h-8
 * - lg:`text-section-title` 16px semibold / min-h-8
 * md / lg 的线上下距都是 `--ui-card-header-pb`(随「行距」:4 / 8 / 12;sm 默认无线,显式画线时固定 pb-2);
 * 标题离自己的分隔线不得比离上方块更远(巡检 `block-title-gap`)。
 * 无说明卡片和非卡片标题行最小高 = 同档按钮高(sm 24 / md 32)。
 * 标题字号只来自字号档 token,宿主不覆盖。
 *
 * 根节点带 `data-block-header`、标题带 `data-block-title`(几何巡检 `block-title-gap` 按这两个约定找,不逐个列部件名)。
 * `part` 是 data-part 前缀:`${part}-header|row|heading|icon|title|count|meta|filters|toolbar|status|description`;操作槽 `${part}-actions`
 * (`part="card"` 时操作槽沿用既有的 `card-action`、左侧筛选槽为 `card-filters`、右侧工具槽为 `card-toolbar`、状态槽为 `card-status`,均由 CardAction 渲染,可点卡片里自动抬到拉伸层之上)。
 * Card 内请用 CardHeader(它按所在 Card 的尺寸 / 贴边 / 出血给 `size` 与 `inset`);Section / FormSection 直接用本组件。
 */
export type BlockHeaderSize = "sm" | "md" | "lg";
export type BlockHeaderTitleTag = "div" | "h2" | "h3" | "h4";

export interface BlockHeaderProps {
  title: ReactNode;
  /** 标题元素,默认 div;需要标题语义时传 h2/h3/h4(样式不变)。 */
  titleAs?: BlockHeaderTitleTag;
  /** 标题元素的 id(给 `aria-labelledby`)。 */
  titleId?: string;
  /** 标题行下方、分隔线之上的说明(caption,可换行)。 */
  description?: ReactNode;
  /** 标题前的序号(「01」「2.3」),等宽数字。 */
  index?: ReactNode;
  icon?: ReactNode;
  count?: ReactNode;
  /** 标题后的状态徽标:只放状态或计数,不放属性 / 分类 / 装饰(UI-RULES §3)。 */
  badge?: ReactNode;
  meta?: ReactNode;
  /**
   * 标题行左侧的内联筛选控件(FilterToggleChip、紧凑 Select、SegmentedToggle 等):
   * 紧跟标题 / 计数 / 徽标之后、右侧留白之前(不与标题一同截断,窄宽时整体换到下一行靠左并可内部折行),
   * 默认注入 `sm` 控件尺寸与按内容定宽(`ContentSizedScope`),且**永不**被收进「⋯」溢出菜单。
   * 搜索框、视图切换与动词按钮留在右侧 `toolbar` / `actions`,与筛选视觉分离。
   */
  filters?: ReactNode;
  /**
   * 标题行右侧的内联工具 / 切换控件(SearchInput、SegmentedToggle、动词入口等):
   * 排在 `status` / `actions` 左侧,与标题垂直居中对齐(`gap-2`),默认注入 `sm` 控件尺寸,且**永不**被收进「⋯」溢出菜单。
   */
  toolbar?: ReactNode;
  /**
   * 标题行最右侧的状态槽（如审批状态徽标「已生效」）：排在 `toolbar` 之后、紧邻 `actions` 左侧，
   * 垂直居中、永不收进「⋯」。用于表达整张卡片 / 单据的流程状态；标题旁提示标记仍用 `badge`。
   */
  status?: ReactNode;
  /** 右侧操作(靠右;`actionsWrap` 缺省时窄到放不下会换到第二行靠右)。 */
  actions?: ReactNode;
  /**
   * 标题行是否允许操作换到第二行。缺省 true。
   * 结构化动作槽传 false:外层保持单行,由 `CardHeaderActions` 按剩余宽度把放不下的收进「⋯」。
   */
  actionsWrap?: boolean;
  /** 缺省 md。 */
  size?: BlockHeaderSize;
  /** 是否有正文(空态收成标题行一行时传 false,自动去掉底部分隔线);缺省 true。 */
  hasBody?: boolean;
  /** 标题带下的发丝线;缺省按 `blockHeaderHasDivider(size, divider, hasBody)` 唯一规则判定。 */
  divider?: boolean;
  /** 标题单行省略(Card 内用);缺省 false = 可换行(Section / FormSection)。 */
  titleTruncate?: boolean;
  /** data-part 前缀,缺省 `block`。 */
  part?: string;
  /** 根元素,缺省 div。 */
  as?: "div" | "header";
  /** 追加到根元素(贴边内边距、出血外边距、下外边距由调用方给)。 */
  className?: string;
  testId?: string;
}

interface SizeSpec {
  row: string;
  title: string;
  /** 带分隔线时线上的下内边距。 */
  padBottom: string;
}

const SIZE_SPEC: Record<BlockHeaderSize, SizeSpec> = {
  sm: { row: "min-h-6", title: "text-body", padBottom: "pb-2" },
  md: { row: "min-h-8", title: "text-card-title", padBottom: "pb-[var(--ui-card-header-pb,12px)]" },
  lg: { row: "min-h-8", title: "text-section-title", padBottom: "pb-[var(--ui-card-header-pb,12px)]" },
};

/**
 * 块标题带是否画底部分隔线(全库唯一判定):
 * - 显式传了 `divider` 时按调用方覆盖值;
 * - 没有正文(`hasBody = false`,如 CardHeader / Section 空态收成标题行一行)时不画线;
 * - 其余按尺寸:`md` / `lg`(分区 / 详情卡)画发丝线,`sm`(紧凑 / KPI 小卡)不画。
 */
export function blockHeaderHasDivider(size: BlockHeaderSize, divider?: boolean, hasBody = true): boolean {
  if (divider !== undefined) return divider;
  if (!hasBody) return false;
  return size !== "sm";
}

// 筛选 / 工具条控件不收缩(放不下就换行;按内容定宽的选择器自带 `max-width: 100%`),已选值不被挤出省略号。
const FILTERS_CLASS = "flex min-h-6 max-w-full shrink-0 flex-wrap items-center gap-2 text-body *:shrink-0";
const TOOLBAR_CLASS = "flex min-h-6 max-w-full shrink-0 flex-wrap items-center justify-end gap-2 text-body *:shrink-0";
const STATUS_CLASS = "flex min-h-6 max-w-full shrink-0 items-center gap-2 whitespace-nowrap text-body";
const TRAILING_BASE = "ml-auto flex max-w-full shrink-0 items-center justify-end gap-2 text-body";
const ACTIONS_BASE = "flex max-w-full shrink-0 items-center justify-end gap-2 text-body";

function joinClasses(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

function ControlSlotContent({ children }: { children: ReactNode }) {
  return (
    <ControlSizeProvider size="sm">
      <ContentSizedScope value>{children}</ContentSizedScope>
    </ControlSizeProvider>
  );
}

function HeaderSlot({ card, part, className, onRef, children }: { card: boolean; part: string; className: string; onRef?: Ref<HTMLElement>; children: ReactNode }) {
  if (card) {
    return (
      <CardAction ref={onRef} part={part} className={className}>
        {children}
      </CardAction>
    );
  }
  return (
    <div ref={onRef as Ref<HTMLDivElement>} className={className} data-part={part}>
      {children}
    </div>
  );
}

/**
 * 标题文字:Card 标题是可点卡片的点击目标(CardTitleLink);Card 之外的块标题(Section / FormSection)
 * 只是文字,不接可点卡片的拉伸层(Section 放进可点卡片里时标题不该变成卡片链接)。
 */
function TitleText({ part, truncate, children }: { part: string; truncate: boolean; children: ReactNode }) {
  if (part === "card") return <CardTitleLink truncate={truncate}>{children}</CardTitleLink>;
  return (
    <span className={`block min-w-0 ${truncate ? "truncate" : ""}`.trim()} data-part={`${part}-title-text`}>
      {children}
    </span>
  );
}

function headerSize(part: string, size: BlockHeaderSize, description: ReactNode): SizeSpec {
  // 带说明的卡片按标题自然行高排版。32px 操作上下各借用 4px 留白，命中区尺寸不变。
  return part === "card" && hasContent(description)
    ? { ...SIZE_SPEC[size], row: size === "sm" ? "" : "[&>[data-part=card-trailing]]:-my-1" }
    : SIZE_SPEC[size];
}

function headingSizing(grow: boolean, shrink: boolean, titleTruncate: boolean): string {
  if (grow) return `${shrink ? "min-w-0" : "min-w-[min(100%,12rem)]"} flex-1`;
  // 有 filters 时不拉满整行(让筛选紧贴短标题);可截断标题封顶 16rem(与 CardHeaderActions 预算 12rem + 4rem 一致),
  // 防止长标题在 flex-wrap 收缩前按自然宽度把 filters 和右侧槽挤到下一行。
  return titleTruncate ? "min-w-0 max-w-[min(100%,16rem)]" : "min-w-0 max-w-full";
}

function Heading({ props, part, spec, shrink, grow }: { props: BlockHeaderProps; part: string; spec: SizeSpec; shrink: boolean; grow: boolean }) {
  const { title, titleAs: TitleTag = "div", titleId, index, icon, count, badge, meta, titleTruncate = false } = props;
  const sizing = headingSizing(grow, shrink, titleTruncate);
  return (
    <div className={`flex ${sizing} items-center gap-2 ${spec.row}`} data-part={`${part}-heading`}>
      {index ? (
        // 序号 12px、等宽数字;不加字距(字距会把两位数字拉成两个记号)。
        <span className="shrink-0 font-mono text-caption tabular-nums text-ink-faint" data-part={`${part}-index`}>
          {index}
        </span>
      ) : null}
      {icon ? (
        <span className="inline-flex size-4 shrink-0 items-center justify-center text-ink-soft [&>svg]:size-4" aria-hidden="true" data-part={`${part}-icon`}>
          {icon}
        </span>
      ) : null}
      <TitleTag id={titleId} className={`m-0 min-w-0 font-semibold text-ink ${spec.title}`} data-part={`${part}-title`} data-block-title="">
        <TitleText part={part} truncate={titleTruncate}>
          {title}
        </TitleText>
      </TitleTag>
      {count !== undefined && count !== null ? (
        <span className="shrink-0 text-caption text-ink-faint tabular-nums" data-part={`${part}-count`}>
          {count}
        </span>
      ) : null}
      {badge}
      {meta ? (
        <span className="min-w-0 truncate text-caption text-ink-faint" data-part={`${part}-meta`}>
          {meta}
        </span>
      ) : null}
    </div>
  );
}

const HeaderFiltersContext = createContext<HTMLElement | null>(null);
const HeaderToolbarContext = createContext<HTMLElement | null>(null);
const HeaderStatusContext = createContext<HTMLElement | null>(null);

/** 标题行左侧 filters 的 DOM 节点(由 HeaderRow 回调 ref 写入 state),供 CardHeaderActions 即时订阅。 */
export function useHeaderFilters(): HTMLElement | null {
  return useContext(HeaderFiltersContext);
}

/** 标题行右侧 toolbar 的 DOM 节点(由 HeaderRow 回调 ref 写入 state),供 CardHeaderActions 即时订阅。 */
export function useHeaderToolbar(): HTMLElement | null {
  return useContext(HeaderToolbarContext);
}

/** 标题行右侧 status 的 DOM 节点(由 HeaderRow 回调 ref 写入 state),供 CardHeaderActions 即时订阅。 */
export function useHeaderStatus(): HTMLElement | null {
  return useContext(HeaderStatusContext);
}

interface RightSlotsProps {
  part: string;
  toolbar: ReactNode;
  status: ReactNode;
  actions: ReactNode;
  actionsWrap: boolean;
  onToolbarRef: Ref<HTMLElement>;
  onStatusRef: Ref<HTMLElement>;
}

function ToolbarSlot({ card, part, onRef, children }: { card: boolean; part: string; onRef: Ref<HTMLElement>; children: ReactNode }) {
  if (!hasContent(children)) return null;
  return (
    <HeaderSlot card={card} part={card ? "card-toolbar" : `${part}-toolbar`} className={TOOLBAR_CLASS} onRef={onRef}>
      <ControlSlotContent>{children}</ControlSlotContent>
    </HeaderSlot>
  );
}

function StatusSlot({ card, part, onRef, children }: { card: boolean; part: string; onRef: Ref<HTMLElement>; children: ReactNode }) {
  if (!hasContent(children)) return null;
  return (
    <HeaderSlot card={card} part={card ? "card-status" : `${part}-status`} className={STATUS_CLASS} onRef={onRef}>
      {children}
    </HeaderSlot>
  );
}

function ActionsSlot({ card, part, wrap, children }: { card: boolean; part: string; wrap: boolean; children: ReactNode }) {
  if (!hasContent(children)) return null;
  return (
    <HeaderSlot card={card} part={card ? "card-action" : `${part}-actions`} className={`${ACTIONS_BASE} ${wrap ? "flex-wrap" : "flex-nowrap"}`}>
      {children}
    </HeaderSlot>
  );
}

/** 右侧三槽放在统一靠右且内部可折行的容器中:无论整体换行还是内部折行,toolbar / status / actions 始终贴右缘。 */
function RightSlots({ part, toolbar, status, actions, actionsWrap, onToolbarRef, onStatusRef }: RightSlotsProps) {
  const showToolbar = hasContent(toolbar);
  if (!showToolbar && !hasContent(status) && !hasContent(actions)) return null;
  const isCard = part === "card";
  const wrap = actionsWrap || showToolbar;
  return (
    <div className={`${TRAILING_BASE} ${wrap ? "flex-wrap" : "flex-nowrap"}`} data-part={`${part}-trailing`}>
      <ToolbarSlot card={isCard} part={part} onRef={onToolbarRef}>{toolbar}</ToolbarSlot>
      <StatusSlot card={isCard} part={part} onRef={onStatusRef}>{status}</StatusSlot>
      <ActionsSlot card={isCard} part={part} wrap={actionsWrap}>{actions}</ActionsSlot>
    </div>
  );
}

function HeaderRow({ props, part, spec }: { props: BlockHeaderProps; part: string; spec: SizeSpec }) {
  const { filters, toolbar, status, actions, actionsWrap = true } = props;
  const [filtersNode, setFiltersNode] = useState<HTMLElement | null>(null);
  const [toolbarNode, setToolbarNode] = useState<HTMLElement | null>(null);
  const [statusNode, setStatusNode] = useState<HTMLElement | null>(null);
  const showFilters = hasContent(filters);
  const isCard = part === "card";
  const wrapRow = actionsWrap || hasContent(toolbar) || showFilters;
  return (
    <HeaderFiltersContext.Provider value={showFilters ? filtersNode : null}>
      <HeaderToolbarContext.Provider value={hasContent(toolbar) ? toolbarNode : null}>
        <HeaderStatusContext.Provider value={hasContent(status) ? statusNode : null}>
          <div className={`flex ${wrapRow ? "flex-wrap" : "flex-nowrap"} items-center gap-2 text-body ${spec.row}`} data-part={`${part}-row`}>
            <Heading props={props} part={part} spec={spec} shrink={!wrapRow} grow={!showFilters} />
            {showFilters ? (
              <HeaderSlot card={isCard} part={isCard ? "card-filters" : `${part}-filters`} className={FILTERS_CLASS} onRef={setFiltersNode}>
                <ControlSlotContent>{filters}</ControlSlotContent>
              </HeaderSlot>
            ) : null}
            <RightSlots
              part={part}
              toolbar={toolbar}
              status={status}
              actions={actions}
              actionsWrap={actionsWrap}
              onToolbarRef={setToolbarNode}
              onStatusRef={setStatusNode}
            />
          </div>
        </HeaderStatusContext.Provider>
      </HeaderToolbarContext.Provider>
    </HeaderFiltersContext.Provider>
  );
}

/**
 * 宽时标题行不换行;窄到「标题组最小宽 + 操作」放不下时,操作换到第二行靠右(比操作还宽则占满整行)。
 * 用 flex-wrap + 标题组 min-w 实现而不是容器查询:不必给根加 container(那会改变 fixed 后代的包含块)。
 * 结构化动作槽(`actionsWrap={false}`):外层单行,标题组可收缩,放不下的动作由槽收进「⋯」。
 */
export function BlockHeader(props: BlockHeaderProps) {
  const { description, size = "md", hasBody = true, divider, part = "block", as: Root = "div", className, testId } = props;
  const spec = headerSize(part, size, description);
  const hasDivider = blockHeaderHasDivider(size, divider, hasBody);
  return (
    <Root
      className={joinClasses("flex shrink-0 flex-col gap-1", hasDivider && `border-b border-hairline ${spec.padBottom}`, className)}
      data-part={`${part}-header`}
      data-block-header=""
      data-size={size}
      data-divider={hasDivider || undefined}
      data-test-id={testId}
    >
      <HeaderRow props={props} part={part} spec={spec} />
      {description ? (
        <p className="m-0 text-caption text-ink-soft" data-part={`${part}-description`}>
          {description}
        </p>
      ) : null}
    </Root>
  );
}

(BlockHeader as unknown as { [CARD_HEADER_MARK]?: true })[CARD_HEADER_MARK] = true;
