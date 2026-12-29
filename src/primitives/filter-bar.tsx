"use client";

import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CONTROL_SIZE_HEIGHT_CLASS, standardControlSize, useStandardControlSize, type ControlSize, type StandardControlSize } from "../control-size";
import { CONTROL_CLASS } from "../control-class-tokens";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { FILTER_BAR_LABEL_CATALOG, type FilterBarLabels } from "./filter-bar-labels";
import { Button } from "./button";
import { ContentSizedScope } from "./content-sized";
import { SizedControls } from "./control-size-bridge";
import { enterSubmitHandler, FilterFormActions, type FilterBarForm } from "./filter-bar-actions";
import { CollapsibleControls } from "./filter-bar-collapse";
import { ExitCollapse } from "./exit-collapse";
import { usePresenceList } from "./use-presence-list";
import { CompactInlineControls } from "./filter-bar-compact";
import { TOGGLE_TEXT } from "./filter-bar-disclosure";
import { filterCells, type FilterCell } from "./filter-bar-layout";
import { useFilterMergeHost, type MergedFilters } from "./filter-merge";
import { hasContent } from "./has-content";
import { useTrailingSlotConsumer } from "./trailing-slot-host";
import { useCompactLayoutState } from "./use-compact-layout";
import { PILL_BASE_CLASS, PILL_COLLAPSE_CLASS, PILL_COLLAPSE_INNER_CLASS, PillRemoveButton, pillToneClass } from "./removable-pill";

export interface FilterChipProps {
  /** 胶囊文字;可为 ReactNode(如带图标 / 高亮),超长截断。 */
  label: ReactNode;
  /** × 按钮的无障碍名称,如「移除筛选：华东」。 */
  clearLabel: string;
  onClear: () => void;
  testId?: string;
}

/** 已生效筛选条件:24px 胶囊;× 视觉 20px,命中区经负外边距扩到 32px(粗指针由 easy-hit 扩到 44px)。 */
export function FilterChip({ label, clearLabel, onClear, testId }: FilterChipProps) {
  return (
    <span
      className={`${PILL_BASE_CLASS} gap-1 border-hairline bg-paper-deep pl-3 pr-1 text-ink`}
      data-part="filter-chip"
      data-test-id={testId}
    >
      <span className="min-w-0 truncate">{label}</span>
      <PillRemoveButton label={clearLabel} onRemove={onClear} part="filter-chip-clear" testId={testId ? `${testId}-clear` : undefined} />
    </span>
  );
}

export interface FilterToggleChipProps {
  label: ReactNode;
  /** 当前是否选中(aria-pressed)。 */
  pressed: boolean;
  onToggle: () => void;
  disabled?: boolean;
  testId?: string;
}

/**
 * 可开关的筛选芯片(多选枚举的一项、「全部」):它是筛选控件,与同一行的输入框、下拉、分段切换同属一族 ——
 * 高度与字号跟随控件尺寸档(`useControlSize`:FilterBar 缺省 sm 即 24px,`size="md"` 为 32px)、控件圆角(`--radius-control`),
 * 不是可删除条件那种全圆角胶囊(FilterChip)。
 * 选中为 action 浅底 + action 字(「深色统一」);粗指针下命中区由 easy-hit 扩到 44px,视觉高度不变。
 */
export function FilterToggleChip({ label, pressed, onToggle, disabled, testId }: FilterToggleChipProps) {
  const tone = pillToneClass(pressed);
  const size = useStandardControlSize();
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      className={`easy-hit inline-flex max-w-full items-center border ${CONTROL_SIZE_HEIGHT_CLASS[size]} ${TOGGLE_TEXT[size]} ${CONTROL_CLASS.radius} shrink-0 px-3 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))] disabled:cursor-not-allowed disabled:opacity-45 ${tone}`}
      data-part="filter-toggle-chip"
      data-test-id={testId}
      onClick={onToggle}
    >
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

export interface FilterBarChip {
  key: string;
  /** 胶囊文字;非字符串时请给 `textValue`,供 × 按钮读屏名插值。 */
  label: ReactNode;
  /** 胶囊的纯文本,用于 `clearChip(text)`;`label` 为字符串时缺省取它。 */
  textValue?: string;
  onClear: () => void;
  /** 落在胶囊上;× 按钮为 `${testId}-clear`。 */
  testId?: string;
}

/** 胶囊的纯文本:显式 textValue → 字符串 / 数字 label → 空串。 */
function chipText(chip: FilterBarChip): string {
  if (chip.textValue !== undefined) return chip.textValue;
  return typeof chip.label === "string" || typeof chip.label === "number" ? String(chip.label) : "";
}

export type { FilterBarForm } from "./filter-bar-actions";
export { FilterMergeScope } from "./filter-merge";

export interface FilterBarProps {
  /**
   * 第一行左侧:本表的筛选控件,顺序 = 范围(未完成 / 全部)→ 状态快筛 → 负责人 → 期间 → 其它条件。
   * 每个子节点是一格(数组 / Fragment 展开);格的键 = 子节点 `name`(`FormField`,路径数组按 `.` 连接)→ React key,
   * 用于和 `activeKeys` 对应。紧凑版式(手机 / 窄工作区)只留第一格,其余收进「筛选」折叠开关(可折叠与否都一样)。
   * 在 `ListPageTemplate` 里时,手机卡片列表的列筛选也并进这个开关(卡片上不再有第二个「筛选」),数字两边相加。
   */
  children?: ReactNode;
  /**
   * 控件行末尾、靠右的附加区,与控件同尺寸档、同一间距(Fragment 里放几个都行)。顺序固定:
   * 业务线(全部 / 内贸 / 外贸)→ 显示方式(列表 / 时间线 / 日历、人民币 / 原币)→ 列设置(`useColumnSettings().trigger`)。
   * 紧凑版式不折叠,与「筛选」开关同一行靠右,放不下时整组换行仍靠右。
   */
  trailing?: ReactNode;
  /** 第二行:已生效条件;为空时不渲染该行。 */
  chips?: readonly FilterBarChip[];
  /** 给了即显示「清除全部」按钮(`labels.clearAll` 为空串时不显示)。 */
  onClearAll?: () => void;
  /**
   * 逐键覆盖默认文案:`clearChip`(胶囊 × 的读屏名)、`clearChipGeneric`、`clearAll`(「清除全部」按钮)、
   * `chips`(条件胶囊行的读屏名)。
   */
  labels?: Partial<FilterBarLabels>;
  /** 默认文案的语言;缺省跟随 `UiLocaleProvider`。 */
  locale?: UiLocale;
  /**
   * 控件行的尺寸档,缺省 `sm`(24px,DESIGN-SPEC §2.1 筛选栏)。控件行里的 EasyUI 控件经 ControlSizeProvider 跟随;
   * antd 控件经 `EasyAntdConfig` 注册的尺寸桥(ConfigProvider componentSize)跟随。
   */
  size?: ControlSize;
  /**
   * 查询表单折叠:控件按容器宽度排成 1–4 列等宽网格,收起时只显示第一行(操作区占最后一格),其余经「展开(N) / 收起」
   * 展开;紧凑版式(手机)只留第一格,其余收进「筛选」折叠开关。
   */
  collapsible?: boolean;
  /** 收起时直接显示的格数;缺省 = 列数 − 1(一行)。紧凑版式固定只留第一格。只对 `collapsible` 生效。 */
  visibleCount?: number;
  /** 受控的收起状态(如应用已保存筛选时恢复 `SavedFilter.collapsed`);非折叠栏指紧凑版式的「筛选」开关。 */
  collapsed?: boolean;
  /** 非受控初始值;缺省:收起区里有生效条件则展开,否则收起。 */
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** 生效中的格键(展开按钮「(N)」与紧凑「筛选」开关的数字只数收起区里的);缺省 = `chips` 的 key。 */
  activeKeys?: readonly string[];
  /**
   * 绑定 antd Form(传 `Form.useForm()` 的实例,FilterBar 须在该 `<Form>` 内):控件行里回车即 `form.submit()`,
   * 操作区出现「查询」「重置」(`resetFields()` 后调 `onReset`)。子节点用 `FormField`。
   */
  form?: FilterBarForm;
  /** 「重置」之后(字段已回到初始值)调用,如重新查询。 */
  onReset?: () => void;
  /** 展开 / 收起的动效覆盖;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  /** 追加到根节点的类名(外边距、宽度等)。 */
  className?: string;
  /**
   * 根节点;「清除全部」按钮为 `${testId}-clear-all`,查询 / 重置 `${testId}-submit` / `${testId}-reset`,
   * 展开开关 `${testId}-toggle`、展开区 `${testId}-more`;紧凑版式折叠区 `${testId}-filters`(开关 `-filters-toggle`、徽标 `-filters-count`)。
   */
  testId?: string;
}

/** 待移交的焦点:等被清除的胶囊真正卸载后再挪,父组件异步删除也不会提前跳。 */
interface PendingFocus {
  removed: readonly string[];
  candidates: readonly string[];
}

function chipKeys(chips: readonly FilterBarChip[] | undefined): string[] {
  return (chips ?? []).map((chip) => chip.key);
}

function focusTarget(root: HTMLElement, candidates: readonly string[]): HTMLElement {
  // 退场收起中的胶囊(inert)不能接焦点。
  const slots = Array.from(root.querySelectorAll<HTMLElement>("[data-chip-key]:not([data-exiting])"));
  for (const key of candidates) {
    const button = slots.find((slot) => slot.dataset.chipKey === key)?.querySelector<HTMLElement>('[data-part="filter-chip-clear"]');
    if (button) return button;
  }
  return root.querySelector<HTMLElement>('[data-part="filter-clear-all"]') ?? root;
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function firstFocusable(container: HTMLElement | null): HTMLElement | null {
  return container?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
}

/** 清除胶囊 / 清除全部后焦点依次落到:后一个胶囊 → 前一个 → 清除全部 → 上提到页签行的 trailing 里第一个可聚焦元素(`promoted`)→ 容器(无处可去时保留空容器到失焦,不把焦点丢给 body;容器不带 `hidden`,保持可聚焦)。 */
function useChipFocusHandoff(rootRef: RefObject<HTMLDivElement | null>, chips: readonly FilterBarChip[] | undefined, promotedRef: RefObject<HTMLElement | null>) {
  const pending = useRef<PendingFocus | null>(null);
  const [holdingFocus, setHoldingFocus] = useState(false);
  const keys = chipKeys(chips);
  // 只在胶囊集合或持焦状态变化时重判;`keys` 由 `keySignature` 完全决定。
  const keySignature = JSON.stringify(keys);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const job = pending.current;
    if (!root || !job || job.removed.some((key) => keys.includes(key))) return;
    pending.current = null;
    const found = focusTarget(root, job.candidates);
    const target = found === root ? (firstFocusable(promotedRef.current) ?? root) : found;
    target.focus();
    if (target !== root) setHoldingFocus(false);
  }, [keySignature, holdingFocus, rootRef, promotedRef]);
  // 只等一帧:onClear 没有移除胶囊(或很晚才移除)时放弃移交,免得焦点在之后某次渲染里突然跳走。
  function arm(job: PendingFocus) {
    pending.current = job;
    setHoldingFocus(true);
    requestAnimationFrame(() => {
      if (pending.current === job) {
        pending.current = null;
        if (rootRef.current !== document.activeElement) setHoldingFocus(false);
      }
    });
  }
  return {
    holdingFocus,
    onBlur(event: FocusEvent<HTMLDivElement>) {
      if (!holdingFocus) return;
      const next = event.relatedTarget;
      if (next instanceof Node && event.currentTarget.contains(next)) return;
      setHoldingFocus(false);
    },
    chipCleared(index: number) {
      arm({ removed: [keys[index]], candidates: [...keys.slice(index + 1), ...keys.slice(0, index).reverse()] });
    },
    allCleared() {
      arm({ removed: keys, candidates: [] });
    },
  };
}

type ControlsProps = Pick<FilterBarProps, "children" | "visibleCount" | "collapsed" | "defaultCollapsed" | "onCollapsedChange" | "motion" | "testId"> & {
  collapsible: boolean;
  size: StandardControlSize;
  /** 查询 / 重置 + trailing;都没有时为 null。 */
  actions: ReactNode;
  activeKeys: readonly string[];
  text: FilterBarLabels;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
};

/**
 * 控件行容器类名:可折叠时是网格的外壳;绑定 form(FormField 标签在控件上方)时底对齐,让查询 / 重置与输入框同一底线。
 * 放不下时**整个控件换行,绝不削掉控件的一截**:桌面一行里控件不收缩(`shrink-0`,不挤出省略号、不被相邻控件压窄);
 * 靠右的操作区排在最后,所以最先换到下一行(换行后仍靠右,自己也可再折行)。每一格最宽与控件行同宽(`max-w-full`):
 * 单个控件比整行还宽时由控件自己处理(输入框收窄、分段切换只滚选项行),不会伸出控件行被外层卡片裁掉。紧凑版式照旧可收缩。
 */
function controlsRowClass(collapsible: boolean, formBound: boolean, compact: boolean): string {
  if (collapsible) return "flex flex-col";
  return `flex flex-wrap ${formBound ? "items-end" : "items-center"} gap-2 [&>*]:max-w-full${compact ? "" : " [&>:not([data-part=filter-trailing])]:shrink-0"}`;
}

/**
 * 非折叠栏在紧凑版式下要收起的格:至少两格,或只有一格但有并入的表格列筛选;
 * 桌面、可折叠栏、只有一格且无并入时为 null(照常一行折行)。
 */
function compactCellsOf(children: ReactNode, collapsible: boolean, compact: boolean, merged: MergedFilters): FilterCell[] | null {
  if (collapsible || !compact) return null;
  const cells = filterCells(children);
  return cells.length > 1 || merged.present ? cells : null;
}

type BodyProps = Omit<ControlsProps, "size"> & { compactCells: FilterCell[] | null; merged: MergedFilters };

/** 控件行内容:可折叠网格 / 紧凑「第一格 + 筛选开关」/ 桌面一行(控件 + 靠右操作区)。 */
function FilterControlsBody({ children, actions, collapsible, onKeyDown, compactCells, ...collapse }: BodyProps) {
  if (collapsible) {
    return (
      <CollapsibleControls actions={actions} {...collapse}>
        {children}
      </CollapsibleControls>
    );
  }
  if (compactCells) return <CompactInlineControls cells={compactCells} actions={actions} formBound={onKeyDown !== undefined} {...collapse} />;
  return (
    <>
      {children}
      {actions ? (
        <div className={`ml-auto flex flex-wrap ${onKeyDown ? "items-end" : "items-center"} gap-2`} data-part="filter-trailing">
          {actions}
        </div>
      ) : null}
    </>
  );
}

/** 控件行:左侧有筛选控件(`children`)时渲染;只有 `trailing` / 查询重置时画靠右的一行(回退,见 `FilterBar`)。可折叠时换成网格。 */
function FilterControlsRow({ size, ...props }: ControlsProps) {
  const compact = useCompactLayoutState() === true;
  const hasCells = filterCells(props.children).length > 0;
  // 紧凑时承接列表表面里卡片的列筛选(一个「筛选」开关,并入的控件同用本行尺寸档);没有左侧筛选控件(不渲染控件行)时不承接,卡片保留自己的开关。
  const merged = useFilterMergeHost(compact && hasCells, size);
  const collapsible = props.collapsible && hasCells;
  const compactCells = compactCellsOf(props.children, collapsible, compact, merged);
  if (!hasCells && !props.actions) return null;
  return (
    <div className={controlsRowClass(collapsible || compactCells !== null, props.onKeyDown !== undefined, compact)} data-part="filter-controls" data-size={size} onKeyDown={props.onKeyDown}>
      <SizedControls size={size}>
        <ContentSizedScope value>
          <FilterControlsBody {...props} collapsible={collapsible} compactCells={compactCells} merged={merged} />
        </ContentSizedScope>
      </SizedControls>
    </div>
  );
}

/** × 按钮读屏名:有纯文本则插值,否则用不带插值的通用文案。 */
function chipClearLabel(text: FilterBarLabels, chip: FilterBarChip): string {
  const value = chipText(chip);
  return value ? text.clearChip(value) : text.clearChipGeneric;
}

/** 操作区内容:查询 / 重置(绑定 form 时)在前,宿主 trailing 在后;都没有时为 null。 */
function controlActions(form: FilterBarForm | undefined, onReset: (() => void) | undefined, trailing: ReactNode, text: FilterBarLabels, testId: string | undefined): ReactNode {
  if (!form && !hasContent(trailing)) return null;
  return (
    <>
      <FilterFormActions form={form} onReset={onReset} text={text} testId={testId} />
      {trailing}
    </>
  );
}

/** 送进页签行尾槽的内容:与控件行同一尺寸档(缺省 sm),`testId` 落在这一层。 */
function PromotedTrailing({ size, testId, innerRef, children }: { size: StandardControlSize; testId?: string; innerRef: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  return (
    <div ref={innerRef} className="flex flex-wrap items-center justify-end gap-2" data-part="filter-trailing" data-promoted="true" data-size={size} data-test-id={testId}>
      <SizedControls size={size}>{children}</SizedControls>
    </div>
  );
}

interface FilterChipsRowProps {
  chips?: readonly FilterBarChip[];
  /** 数据里的胶囊 + 退场中的胶囊(由 FilterBar 持有,根节点据此留到退场结束)。 */
  entries: ReturnType<typeof useChipEntries>;
  onClearAll?: () => void;
  text: FilterBarLabels;
  handoff: ReturnType<typeof useChipFocusHandoff>;
  testId?: string;
}

const NO_CHIPS: readonly FilterBarChip[] = [];
const chipKey = (chip: FilterBarChip) => chip.key;

function useChipEntries(chips: readonly FilterBarChip[] | undefined) {
  return usePresenceList(chips ?? NO_CHIPS, chipKey);
}

/**
 * 胶囊行:onClear 照常立即调用(数据立刻变),被清除的胶囊靠 `usePresenceList` 留在行里收起淡出(inert),
 * 焦点移交只看数据里的 key,不受退场项影响。
 */
function FilterChipsRow({ chips, entries, onClearAll, text, handoff, testId }: FilterChipsRowProps) {
  if (entries.length === 0) return null;
  const clearAllTestId = testId ? `${testId}-clear-all` : undefined;
  return (
    <div role="group" aria-label={text.chips} className="flex flex-wrap items-center gap-2" data-part="filter-chips">
      {entries.map(({ key, item: chip, exiting, onExited }) => (
        <span key={key} className="contents" data-chip-key={key} data-exiting={exiting ? "true" : undefined}>
          <ExitCollapse exiting={exiting} onExited={onExited} className={PILL_COLLAPSE_CLASS} innerClassName={PILL_COLLAPSE_INNER_CLASS}>
            <FilterChip
              label={chip.label}
              clearLabel={chipClearLabel(text, chip)}
              testId={chip.testId}
              onClear={() => {
                handoff.chipCleared((chips ?? NO_CHIPS).findIndex((live) => live.key === key));
                chip.onClear();
              }}
            />
          </ExitCollapse>
        </span>
      ))}
      {onClearAll && text.clearAll && chips && chips.length > 0 ? (
        <Button
          variant="ghost"
          size="xs"
          onClick={() => {
            handoff.allCleared();
            onClearAll();
          }}
          data-part="filter-clear-all"
          testId={clearAllTestId}
        >
          {text.clearAll}
        </Button>
      ) : null}
    </div>
  );
}

function promotedPortal(slot: HTMLElement | null, actions: ReactNode, size: StandardControlSize, innerRef: RefObject<HTMLDivElement | null>, testId?: string): ReactNode {
  if (!slot || !actions) return null;
  return createPortal(<PromotedTrailing size={size} innerRef={innerRef} testId={testId}>{actions}</PromotedTrailing>, slot);
}

interface Promotion {
  /** 左侧有没有筛选控件。 */
  hasLeft: boolean;
  /** 留在原位的控件行里的操作区(上提时为 null)。 */
  rowActions: ReactNode;
  /** 送进页签行尾槽的 portal(没上提 / 槽未挂载时为 null)。 */
  portal: ReactNode;
}

/** 上提决策:只由「左侧有没有控件」与是否在尾槽消费域内决定,与 chips 无关。 */
function usePromotion(children: ReactNode, actions: ReactNode, size: StandardControlSize, promotedRef: RefObject<HTMLDivElement | null>, testId: string | undefined): Promotion {
  const hasLeft = filterCells(children).length > 0;
  const slot = useTrailingSlotConsumer(!hasLeft && actions !== null);
  const promoted = !hasLeft && slot !== undefined;
  return { hasLeft, rowActions: promoted ? null : actions, portal: promoted ? promotedPortal(slot, actions, size, promotedRef, testId) : null };
}

/**
 * 筛选栏:控件行(`collapsible` 时为可折叠网格)+ 条件胶囊行。
 *
 * 左侧没有筛选控件(`children` 为空)时,`trailing`(及查询 / 重置)有两种去处,**只由「左侧有没有控件」决定,与 `chips` 无关**
 * (胶囊出现 / 消失不会让 trailing 在两处之间挪动、重挂):
 * - 在尾槽消费域里(`ListPageTemplate` 有视图页签行时的筛选区,见 `trailing-slot.tsx`),内容 portal 进页签行右端的尾槽;
 *   `FilterBar` 原位只画胶囊行(没有胶囊则不渲染任何节点,模板的筛选区 `empty:hidden` 收起)。宿主再包一层组件也一样,因为走的是 context。
 *   服务端 / 水合首帧 / 槽节点尚未挂载时 trailing 渲染为空,槽挂载后下一次提交才送入,没有水合不一致。
 * - 没有尾槽(没有页签行,或不在消费域里:模板正文、浮层)时,画单独一行,`trailing` 靠右(回退)。
 */
export function FilterBar(props: FilterBarProps) {
  const { children, trailing, chips, onClearAll, labels, locale, className, testId, form, onReset, activeKeys } = props;
  // 半高 2xs 不是筛选栏的档:按 sm。
  const size = standardControlSize(props.size ?? "sm");
  const text = useDefaultLabels(FILTER_BAR_LABEL_CATALOG, labels, locale);
  const rootRef = useRef<HTMLDivElement>(null);
  const promotedRef = useRef<HTMLDivElement>(null);
  const handoff = useChipFocusHandoff(rootRef, chips, promotedRef);
  const { hasLeft, rowActions, portal } = usePromotion(children, controlActions(form, onReset, trailing, text, testId), size, promotedRef, testId);
  const chipEntries = useChipEntries(chips);
  const showRoot = hasLeft || chipEntries.length > 0 || rowActions !== null || handoff.holdingFocus;
  return (
    <>
      {portal}
      {showRoot ? (
        <div ref={rootRef} tabIndex={-1} onBlur={handoff.onBlur} className={["flex flex-col gap-2 outline-none", className].filter(Boolean).join(" ")} data-part="filter-bar" data-test-id={testId}>
          <FilterControlsRow
            size={size}
            collapsible={Boolean(props.collapsible)}
            actions={rowActions}
            activeKeys={activeKeys ?? chipKeys(chips)}
            text={text}
            onKeyDown={enterSubmitHandler(form)}
            visibleCount={props.visibleCount}
            collapsed={props.collapsed}
            defaultCollapsed={props.defaultCollapsed}
            onCollapsedChange={props.onCollapsedChange}
            motion={props.motion}
            testId={testId}
          >
            {children}
          </FilterControlsRow>
          <FilterChipsRow chips={chips} entries={chipEntries} onClearAll={onClearAll} text={text} handoff={handoff} testId={testId} />
        </div>
      ) : null}
    </>
  );
}
