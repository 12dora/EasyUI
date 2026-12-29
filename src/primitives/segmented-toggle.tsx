"use client";

import { useCallback, useState, type KeyboardEvent } from "react";

import { CONTROL_SIZE_HEIGHT_CLASS, standardControlSize, type ControlSize, type StandardControlSize } from "../control-size";
import { CONTROL_INVALID_CLASS } from "../control-class-tokens";
import type { MotionProp } from "../motion-policy";
import type { IntentHandlers } from "./intent-episode";
import { useSegmentedOverflow } from "./segmented-overflow";
import { tabPanelId, tabTriggerId } from "./tab-ids";
import { TabIndicator } from "./tab-indicator-view";
import { useTabIntent } from "./tab-intent";
import { useIntentSelect } from "./tab-pending";

export interface SegmentedToggleOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
  /** 选项旁的小号计数(等宽数字),如「待办 12」;不给不渲染(给了 `countDigits` 时留空占位)。 */
  readonly count?: number;
}

/** 尺寸档:sm 24 / md 32 / lg 40(DESIGN-SPEC §2.1,分段切换缺省 sm);半高 2xs 按 sm(选项文字放不进 16px)。 */
export type SegmentedToggleSize = ControlSize;

export interface SegmentedToggleProps<T extends string> {
  /**
   * 当前值;不对应任何选项时没有选中项(表单里尚未取值)。点选后先把所选项画成选中,`value` 一变(或超时仍未变)即以 `value` 为准;
   * 给了 `idBase` 时,同名 `TabPanel` / `TabSwitchPanel` 在 `value` 追上之前标记加载中。
   */
  readonly value: T;
  readonly options: readonly SegmentedToggleOption<T>[];
  /** 选中回调;离开确认被「留下」或返回 `false`(异步 resolve `false` / reject)时撤销所点项的先行选中(同 TabList `onSelect`)。 */
  readonly onChange: (value: T) => unknown;
  /** 读屏名(group / tablist 的名称),如「统计周期」。 */
  readonly "aria-label": string;
  /** 指向可见标签的 id(`FieldSegmented` 在 Field 里注入 Field 标签 id);给了就优先于 `aria-label` 作组名。 */
  readonly "aria-labelledby"?: string;
  /** 说明 / 错误文字节点的 id(`Form.Item`、库 `Field` 注入),落到根节点。 */
  readonly "aria-describedby"?: string;
  /** 校验失败:根节点 `aria-invalid`,轨道描边转 `--signal`(与 Field 输入框同一外观)。 */
  readonly "aria-invalid"?: boolean | "true" | "false";
  /** 缺省 `sm`(工具栏档);与同一行的 md 表单控件并排时给 `md`。 */
  readonly size?: SegmentedToggleSize;
  /** 整组禁用(选项各自的 `disabled` 照常生效)。 */
  readonly disabled?: boolean;
  /** 撑满父容器宽度,选项等分(表单里与输入框同宽)。缺省按内容宽度。 */
  readonly block?: boolean;
  /**
   * 计数槽的预留位数(1–6):给了就每个选项都渲染计数槽,最小宽 N 个等宽数字;`count` 还没取到的选项是空占位。
   * 计数随后到达(位数不超过 N)时控件宽度不变 —— 筛选行不在首帧之后被撑宽、挤走后面的控件。
   * 计数异步加载的快筛按预期的最大位数给;确定没有计数(加载失败)时不要再传。
   */
  readonly countDigits?: number;
  /** 根节点 id(表单项的 label / 校验失败滚动定位用)。 */
  readonly id?: string;
  /** 追加到根节点(外框)。 */
  readonly className?: string;
  readonly testId?: string;
  readonly dataOptionAttribute?: `data-${string}`;
  /**
   * 给了就按 tablist 渲染;缺省保持 group + aria-pressed。
   * 必须与页面上 TabSwitch(TabSwitchPanel)或 TabPanel 使用同一 idBase:tab 的 aria-controls 指向 `tabPanelId(idBase, value)`,
   * 没有对应面板时 aria-controls 悬空。
   */
  readonly idBase?: string;
  /**
   * 指针移入 / 聚焦到未选中的选项时调用一次(参数为选项 value),宿主在这里预取该视图的内容;须幂等。
   * 与 TabList `onTabIntent` 同一套接触去重;group 与 tablist 两种模式都触发,禁用项不触发。
   */
  readonly onTabIntent?: (key: string) => void;
  /** 选中滑块的动效覆盖(navigation 类,与 TabList 同一套):"none" 直接换位,或预设名 / 局部 spec;缺省跟随 MotionPolicy。 */
  readonly motion?: MotionProp;
}

/**
 * 三层:根节点(外框,盒子 = 控件本身,对齐巡检与宿主排版量它)→ 轨道(描边 + 圆角 + 底色,**不滚动、不裁剪**)→ 选项行。
 * - 按内容定宽(缺省):根节点 `w-max max-w-full`,正好包住整条轨道;父容器放得下时没有任何一层带 overflow,
 *   描边、圆角、选中项投影、校验外环、触屏命中区(easy-hit 的 ::after)都不会被自己裁掉。
 * - 父容器确实放不下整条轨道(`useSegmentedOverflow`:选项总宽 > 选项行宽 + 1px;粗指针下命中区伸出窄选项的部分不算内容)时,只有选项行打开横向滚动;
 *   描边与两端圆角在外面的轨道上,滚到哪里都完整可见。滚动时选项行纵向各让出 2px(轨道内边距,选中项投影不被裁),
 *   粗指针下让出 13px(最矮的 sm 是 24px 轨道里 18px 的选项,::after 扩到 44px 正好 13px),等量负外边距,不占布局。
 */
const ROOT_CLASS = "max-w-full";
const INLINE_ROOT_CLASS = "inline-flex w-max align-middle";
/** 撑满:根与轨道占满一行,选项等分(选项文字过长、放不下时同样只滚选项行)。 */
const BLOCK_ROOT_CLASS = "flex w-full";
const BLOCK_OPTION_CLASS = "flex-1 justify-center";

const TRACK_CLASS =
  "flex min-w-0 flex-auto items-stretch rounded-[var(--radius-control)] border border-hairline bg-paper-subtle p-0.5";

/** `relative`:选中滑块以选项行为定位容器,滚动时随选项一起滚。 */
const SCROLLER_CLASS = "relative flex min-w-0 flex-auto items-stretch";
const SCROLLER_OVERFLOW_CLASS =
  "overflow-x-auto scrollbar-hide -my-0.5 py-0.5 " +
  "[@media(pointer:coarse)]:-my-[13px] [@media(pointer:coarse)]:py-[13px]";

/** 计数槽预留位数的上限:再多就不是「选项旁的小号计数」了。 */
const MAX_COUNT_DIGITS = 6;

const OPTION_SIZE_CLASS: Record<StandardControlSize, string> = {
  sm: "px-2.5 text-caption",
  md: "px-3 text-body",
  lg: "px-4 text-body-plus",
};

/**
 * 选中外观:浅色是轨道(paper-subtle)上的白底 + 浅投影;深色里 paper 与轨道只差一点亮度,
 * 投影加深到 0.5(与定稿预览的 selShadow 一致)才看得出来。平时画在滑块(TabList 的 pill 指示条)上,切换时滑过去;
 * 滑块还没量到位置(服务端渲染、水合前、选项行被隐藏)时由选中项自己画,量到后在绘制前交给滑块(首次落位不滑)。
 */
const SELECTED_SKIN =
  "bg-paper shadow-[0_1px_2px_rgb(var(--shadow-ink)/0.14)] " +
  "[:root[data-color-scheme=dark]_&]:shadow-[0_1px_2px_rgb(var(--shadow-ink)/0.5)]";
const THUMB_SKIN = `rounded-[calc(var(--radius-control)-2px)] ${SELECTED_SKIN}`;
const ACTIVE_OPTION_CLASS = "font-semibold text-ink";
/** 禁用项的不透明度(`opacity-45`);选中项禁用时滑块一起变淡。 */
const DISABLED_OPACITY = 0.45;
/** 滑块按这个选择器量选项(选项行里只有选项按钮)。 */
const OPTION_SELECTOR = "button";

/** `relative z-[1]`:选项叠在滑块之上。`skinned`:滑块未就位,选中项自己画选中外观。 */
function optionClass(active: boolean, skinned: boolean, disabled: boolean | undefined, size: StandardControlSize, block: boolean): string {
  return `easy-hit relative z-[1] inline-flex h-full shrink-0 ${block ? BLOCK_OPTION_CLASS : ""} items-center gap-1 whitespace-nowrap rounded-[calc(var(--radius-control)-2px)] leading-none transition-colors ${OPTION_SIZE_CLASS[size]} ${
    active ? ACTIVE_OPTION_CLASS : "text-ink-soft hover:text-ink"
  }${skinned ? ` ${SELECTED_SKIN}` : ""} ${disabled ? "cursor-not-allowed opacity-45" : ""}`;
}

/** 方向键 / Home / End 的目标下标;其余键返回 null。 */
function keyTarget(key: string, current: number, count: number): number | null {
  if (key === "ArrowRight") return (current + 1) % count;
  if (key === "ArrowLeft") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** 从目标下标沿按键方向找第一个可用选项,跳过禁用项。 */
function nextEnabled<T extends string>(options: readonly SegmentedToggleOption<T>[], start: number, step: number): SegmentedToggleOption<T> | undefined {
  const count = options.length;
  for (let i = 0; i < count; i += 1) {
    const option = options[(start + i * step + count * count) % count];
    if (option && !option.disabled) return option;
  }
  return undefined;
}

/** 键盘与点击共用的当前值 / 选中回调(乐观值优先于 `props.value`)。 */
interface Selection<T extends string> {
  readonly value: T;
  readonly select: (value: T) => void;
}

function handleTabKey<T extends string>(event: KeyboardEvent<HTMLDivElement>, props: SegmentedToggleProps<T>, { value, select }: Selection<T>): void {
  const { idBase = "" } = props;
  const options = effectiveOptions(props.options, props.disabled);
  // 从焦点所在的选项出发(先行选中被撤销后焦点可能不在选中项上),焦点不在选项上时退回选中项。
  const focused = options.findIndex((option) => tabTriggerId(idBase, option.value) === (event.target as HTMLElement).id);
  const current = focused >= 0 ? focused : Math.max(options.findIndex((option) => option.value === value), 0);
  const index = keyTarget(event.key, current, options.length);
  if (index === null) return;
  event.preventDefault();
  const step = event.key === "ArrowLeft" || event.key === "End" ? -1 : 1;
  const target = nextEnabled(options, index, step);
  if (!target) return;
  select(target.value);
  event.currentTarget.ownerDocument.getElementById(tabTriggerId(idBase, target.value))?.focus();
}

/** 整组禁用时每个选项都按禁用处理(键盘、点击、样式同一条路径)。 */
function effectiveOptions<T extends string>(options: readonly SegmentedToggleOption<T>[], disabled: boolean | undefined): readonly SegmentedToggleOption<T>[] {
  return disabled ? options.map((option) => (option.disabled ? option : { ...option, disabled: true })) : options;
}

interface OptionButtonProps<T extends string> {
  readonly option: SegmentedToggleOption<T>;
  readonly active: boolean;
  /** 滑块还没就位:选中项自己画选中外观。 */
  readonly skinned: boolean;
  readonly size: StandardControlSize;
  readonly block: boolean;
  /** tablist 模式的 tab 属性;group 模式为 null(改用 aria-pressed)。 */
  readonly tab: { idBase: string; focusable: boolean } | null;
  readonly dataOptionAttribute?: `data-${string}`;
  /** 计数槽预留位数(已归一);undefined = 不预留。 */
  readonly countDigits: number | undefined;
  readonly onChange: (value: T) => void;
  /** 预取意图处理(`onTabIntent`);没给或禁用时为 undefined。 */
  readonly intent: IntentHandlers | undefined;
}

/** 预留位数归一:非正数 / 非有限数视为不预留,向上取整并封顶。 */
function countDigitsOf(digits: number | undefined): number | undefined {
  if (digits === undefined || !Number.isFinite(digits) || digits <= 0) return undefined;
  return Math.min(Math.ceil(digits), MAX_COUNT_DIGITS);
}

/** 计数槽:有计数画数字;没有计数但预留了位数时画等宽的空占位(读屏不读),计数到达后原位填入。 */
function CountSlot({ count, digits }: { count: number | undefined; digits: number | undefined }) {
  if (count === undefined && digits === undefined) return null;
  const pending = count === undefined;
  return (
    <span
      className="tabular-nums opacity-70"
      data-part="segmented-count"
      data-pending={pending ? "true" : undefined}
      aria-hidden={pending || undefined}
      style={digits === undefined ? undefined : { minWidth: `${digits}ch` }}
    >
      {count}
    </span>
  );
}

function OptionButton<T extends string>({ option, active, skinned, size, block, tab, dataOptionAttribute, countDigits, onChange, intent }: OptionButtonProps<T>) {
  const a11y = tab
    ? {
        role: "tab",
        id: tabTriggerId(tab.idBase, option.value),
        "aria-selected": active,
        "aria-controls": active ? tabPanelId(tab.idBase, option.value) : undefined,
        tabIndex: tab.focusable ? 0 : -1,
      }
    : { "aria-pressed": active };
  return (
    <button
      type="button"
      className={optionClass(active, skinned, option.disabled, size, block)}
      disabled={option.disabled}
      onClick={() => {
        if (!option.disabled) onChange(option.value);
      }}
      data-active={active ? "true" : "false"}
      {...(dataOptionAttribute ? { [dataOptionAttribute]: option.value } : {})}
      aria-disabled={option.disabled || undefined}
      {...a11y}
      {...intent}
    >
      {option.label}
      <CountSlot count={option.count} digits={countDigits} />
    </button>
  );
}

/** value 越界或指向禁用项时,tab stop 落到第一个可用项;禁用按钮不可聚焦,否则整条键盘不可达。 */
function rovingValueOf<T extends string>(options: readonly SegmentedToggleOption<T>[], value: T): T | undefined {
  if (options.some((option) => option.value === value && !option.disabled)) return value;
  return options.find((option) => !option.disabled)?.value;
}

/** 根节点的角色、外观与键盘处理:给了 idBase 是 tablist(方向键切换),否则 group。 */
function rootAttributes<T extends string>(props: SegmentedToggleProps<T>, block: boolean, selection: Selection<T>) {
  const tablist = props.idBase !== undefined;
  return {
    className: `${ROOT_CLASS} ${block ? BLOCK_ROOT_CLASS : INLINE_ROOT_CLASS} ${props.className ?? ""}`.trim(),
    role: tablist ? "tablist" : "group",
    "data-block": block ? "true" : undefined,
    "aria-disabled": props.disabled || undefined,
    "aria-labelledby": props["aria-labelledby"],
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
    ...(tablist ? { onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => handleTabKey(event, props, selection) } : {}),
  };
}

/** 回调宿主并先行选中(离开确认 / 返回值见 `useIntentSelect`)。 */
function useSelection<T extends string>(props: SegmentedToggleProps<T>): Selection<T> {
  const { shown, select } = useIntentSelect(props.value, props.idBase, props.onChange);
  const pick = useCallback((next: T) => select(next), [select]);
  return { value: shown, select: pick };
}

/**
 * 选项行节点放在 state 里(滑块与溢出检测都量它)。`signature` = 决定选项盒子的全部输入(选项值 / 文案 / 计数 / 禁用、
 * 选中值、尺寸档、撑满、计数槽位数):只有它变了(或盒子变了,ResizeObserver)才重新量,父级无关的重渲染不读布局。
 */
function useScroller(signature: string, optionsKey: string) {
  const [scroller, attach] = useState<HTMLDivElement | null>(null);
  const overflowing = useSegmentedOverflow(scroller, signature, optionsKey);
  return { scroller, attach, overflowing };
}

/** 选项集合的签名(不含选中值):选项数组每次渲染换引用也不会让它变。 */
function optionsKeyOf<T extends string>(options: readonly SegmentedToggleOption<T>[]): string {
  return options.map((option) => `${option.value}\u0000${option.label}\u0000${option.count ?? ""}\u0000${option.disabled ? 1 : 0}`).join("\u0002");
}

/** 几何签名 = 选项集合 + 选中值(选中项加粗会变宽)+ 尺寸档 / 撑满 / 计数槽位数。 */
function optionsSignature(optionsKey: string, value: string, size: StandardControlSize, block: boolean, countDigits: number | undefined): string {
  return `${optionsKey}\u0001${value}\u0001${size}\u0001${block ? 1 : 0}\u0001${countDigits ?? ""}`;
}

interface ThumbProps<T extends string> {
  readonly scroller: HTMLDivElement | null;
  readonly options: readonly SegmentedToggleOption<T>[];
  readonly value: T;
  readonly size: StandardControlSize;
  readonly block: boolean;
  readonly countDigits: number | undefined;
  /** 选项行进入滚动时纵向多了内边距,选项的 offsetTop 跟着变。 */
  readonly overflowing: boolean;
  readonly motion: MotionProp | undefined;
  readonly testId: string | undefined;
  readonly onPlacedChange: (placed: boolean) => void;
}

/** 选中滑块:value 不对应任何选项时不显示;首次落位不滑,之后切换滑过去(motion none / 减少动态直接换位)。 */
function SelectedThumb<T extends string>({ scroller, options, value, size, block, countDigits, overflowing, motion, testId, onPlacedChange }: ThumbProps<T>) {
  const keys = options.map((option) => option.value);
  // 文字之外决定选项盒子的输入:尺寸档、撑满、计数槽位数、滚动内边距。
  const signature = `${size}|${block ? 1 : 0}|${countDigits ?? ""}|${overflowing ? 1 : 0}`;
  const activeDisabled = options.some((option) => option.value === value && option.disabled);
  return (
    <TabIndicator
      strip={scroller}
      keys={keys}
      activeKey={value}
      axis="x"
      kind="pill"
      selector={OPTION_SELECTOR}
      signature={signature}
      skin={THUMB_SKIN}
      shownOpacity={activeDisabled ? DISABLED_OPACITY : 1}
      motion={motion}
      testId={testId}
      onPlacedChange={onPlacedChange}
    />
  );
}

export function SegmentedToggle<T extends string>(props: SegmentedToggleProps<T>) {
  const { "aria-label": ariaLabel, testId, dataOptionAttribute, idBase, id, block = false } = props;
  const selection = useSelection(props);
  const { value, select } = selection;
  const size = standardControlSize(props.size ?? "sm");
  const options = effectiveOptions(props.options, props.disabled);
  const rovingValue = rovingValueOf(options, value);
  const intentFor = useTabIntent(props.onTabIntent);
  const countDigits = countDigitsOf(props.countDigits);
  const optionsKey = optionsKeyOf(options);
  const { scroller, attach, overflowing } = useScroller(optionsSignature(optionsKey, value, size, block, countDigits), optionsKey);
  const [thumbPlaced, setThumbPlaced] = useState(false);
  return (
    <div
      id={id}
      aria-label={ariaLabel}
      data-test-id={testId}
      data-part="segmented-toggle"
      data-size={size}
      data-overflowing={overflowing ? "true" : undefined}
      {...rootAttributes(props, block, selection)}
    >
      {/* 外观描边在轨道上:aria-invalid 同步写到轨道,CONTROL_INVALID_CLASS 与属性在同一节点。 */}
      <div className={`${TRACK_CLASS} ${CONTROL_INVALID_CLASS} ${CONTROL_SIZE_HEIGHT_CLASS[size]}`} data-part="segmented-track" aria-invalid={props["aria-invalid"]}>
        <div ref={attach} className={overflowing ? `${SCROLLER_CLASS} ${SCROLLER_OVERFLOW_CLASS}` : SCROLLER_CLASS} data-part="segmented-scroller">
          {options.map((option) => (
            <OptionButton
              key={option.value}
              option={option}
              active={value === option.value}
              skinned={value === option.value && !thumbPlaced}
              size={size}
              block={block}
              tab={idBase !== undefined ? { idBase, focusable: option.value === rovingValue } : null}
              dataOptionAttribute={dataOptionAttribute}
              countDigits={countDigits}
              onChange={select}
              intent={intentFor(option.value, value === option.value, option.disabled)}
            />
          ))}
          <SelectedThumb scroller={scroller} options={options} value={value} size={size} block={block} countDigits={countDigits} overflowing={overflowing} motion={props.motion} testId={testId} onPlacedChange={setThumbPlaced} />
        </div>
      </div>
    </div>
  );
}
