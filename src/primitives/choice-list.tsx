"use client";

/**
 * 单选行:整行可点的「标题 + 说明」选项(方案 / 模板 / 发货方式这类需要一句解释的单选)。
 * 原生 radio 视觉隐藏但保留:键盘(方向键在组内移动并选中、Tab 进出组)与读屏语义全由浏览器提供;
 * 行首圆点只是外观。选中行 `border-action bg-action-soft`;禁用行可带原因,挂到 radio 的 aria-describedby。
 * - `layout="grid"` + `columns`:CSS 网格;仅网格在组外包一层 `@container`(w-full),手机宽度退回单列。
 * - `variant="button"`:紧凑描边胶囊(无圆点、不渲染说明),选中 = 操作色族浅底 + 深字(与 RemovablePill 选中一致)。
 * - `variant="compact"`:无框单行(圆点 + 标题 + 弱化说明 + 行末操作),行高同紧凑表格行、手机为触控尺寸,行间无缝;
 *   悬停 / 选中只换底色,长标题与说明截断(字符串带 `title`),操作不收缩。
 * - `actions`(行式与紧凑式):行内靠右的行操作;按钮不能放进 `<label>`,有操作时外框与 label 分开(label 铺满外框)。
 * - 可直接作 antd `Form.Item` 子节点:`value` / `onChange` 可不给,`id` / `aria-describedby` / `aria-invalid` 落到组上。
 */
import type { UiLocale } from "../label-locale";
import { useId, type ChangeEvent, type ReactNode } from "react";

import { useDefaultLabels } from "../use-default-labels";
import { pillToneClass } from "./removable-pill";
import { CHOICE_LIST_LABEL_CATALOG, type ChoiceListLabels } from "./choice-list-labels";

export type { ChoiceListLabels } from "./choice-list-labels";

export interface ChoiceRowProps {
  /** 同组 radio 的 name(ChoiceList 自动生成)。 */
  readonly name: string;
  readonly value: string;
  readonly checked: boolean;
  readonly onSelect: (value: string) => void;
  readonly title: ReactNode;
  /** 标题下的一句说明,挂到 radio 的 aria-describedby。 */
  readonly description?: ReactNode;
  readonly disabled?: boolean;
  /** 禁用原因(仅禁用时渲染),同样挂到 aria-describedby,读屏能听到为何不可选。 */
  readonly disabledReason?: ReactNode;
  /** radio 的 data-test-id;整行为 `${testId}-row`。 */
  readonly testId?: string;
  /** `row`(缺省):圆点 + 标题 + 说明;`compact`:无框单行;`button`:紧凑胶囊,不渲染说明。 */
  readonly variant?: ChoiceVariant;
  /** 行操作(`button` 忽略):行内靠右、垂直居中;`row` 窄宽时换到文字下方,`compact` 恒在行末。点它不选中该行,禁用行上照常可用。 */
  readonly actions?: ReactNode;
}

export type ChoiceVariant = "row" | "compact" | "button";
export type ChoiceLayout = "list" | "grid";

const ROW_SURFACE = "rounded-[var(--radius-control)] border px-3 py-2.5 transition-colors";

const ROW_BASE =
  `relative flex items-start gap-2.5 ${ROW_SURFACE} ` +
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[rgb(var(--amber))]/50";

// 带操作的行:只有 radio 的焦点描外框,操作按钮聚焦时只描按钮自己。
const FRAME_BASE =
  `relative flex flex-wrap content-start items-center gap-x-2.5 gap-y-2 ${ROW_SURFACE} ` +
  "has-[>label>input:focus-visible]:outline-2 has-[>label>input:focus-visible]:outline-offset-2 has-[>label>input:focus-visible]:outline-[rgb(var(--amber))]/50";

// label 的 ::after 铺满外框(label 自身不定位),点框内空白仍选中;basis 决定何时把操作挤到下一行。
const FRAME_LABEL = "flex min-w-0 grow basis-56 cursor-[inherit] items-start gap-2.5 after:absolute after:inset-0";

// relative 让操作画在 ::after 之上。
const FRAME_ACTIONS = "relative ml-auto flex max-w-full shrink-0 cursor-default flex-wrap items-center justify-end gap-1";

// 紧凑行:无边框,行高同紧凑表格行(36px),手机 / 触屏 44px;焦点环画在行内,行间无缝时不压到邻行。
const LINE_SURFACE = "min-h-9 rounded-[var(--radius-control)] px-2 transition-colors max-md:min-h-11 pointer-coarse:min-h-11";

const LINE_BASE =
  `relative flex items-center gap-2.5 ${LINE_SURFACE} ` +
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-[rgb(var(--amber))]/50";

const LINE_FRAME =
  `relative flex items-center gap-2.5 ${LINE_SURFACE} ` +
  "has-[>label>input:focus-visible]:outline-2 has-[>label>input:focus-visible]:outline-offset-[-2px] has-[>label>input:focus-visible]:outline-[rgb(var(--amber))]/50";

const LINE_LABEL = "flex min-w-0 flex-1 cursor-[inherit] items-center gap-2.5 after:absolute after:inset-0";

const LINE_ACTIONS = "relative ml-auto flex shrink-0 cursor-default items-center gap-1";

/** `row` 与 `compact` 两种行的类名:单 label 行 / 带操作的外框、label、操作区,以及三种状态的色调。 */
const ROW_FORMS = {
  row: {
    plain: ROW_BASE,
    frame: FRAME_BASE,
    label: FRAME_LABEL,
    actions: FRAME_ACTIONS,
    checked: "border-action bg-action-soft",
    idle: "border-ink/15 hover:bg-ink/[0.03]",
    disabled: "border-ink/10 opacity-60",
    // 操作在禁用行上仍可用,淡化只落在文字区;边框色按整行淡化折算(10% × 60%),观感与无操作的禁用行一致。
    frameDisabled: "border-ink/[0.06]",
  },
  compact: {
    plain: LINE_BASE,
    frame: LINE_FRAME,
    label: LINE_LABEL,
    actions: LINE_ACTIONS,
    checked: "bg-action-soft",
    idle: "hover:bg-ink/[0.04]",
    disabled: "opacity-60",
    frameDisabled: "",
  },
} as const;

type RowForm = (typeof ROW_FORMS)[keyof typeof ROW_FORMS];

const BUTTON_BASE =
  "easy-hit relative inline-flex min-h-8 items-center justify-center rounded-[var(--radius-control)] border px-3 py-1 text-body font-medium transition-colors " +
  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[rgb(var(--amber))]/50";

function buttonClass(checked: boolean, disabled: boolean | undefined): string {
  if (disabled) return `${BUTTON_BASE} cursor-not-allowed border-hairline text-ink-faint opacity-60`;
  // 选中色与 RemovablePill 同源;字重在 BUTTON_BASE 统一为 medium,选中时胶囊宽度不跳。
  return `${BUTTON_BASE} cursor-pointer ${pillToneClass(checked)}`;
}

function rowClass(form: RowForm, checked: boolean, disabled: boolean | undefined, base: string = form.plain, disabledTone: string = form.disabled): string {
  if (disabled) return `${base} cursor-not-allowed ${disabledTone}`.trim();
  return `${base} cursor-pointer ${checked ? form.checked : form.idle}`;
}

/** 行首圆点:外圈 + 选中时的实心点,纯外观(aria-hidden)。 */
function ChoiceDot({ checked, offset }: { checked: boolean; offset: string }) {
  return (
    <span
      aria-hidden="true"
      data-part="dot"
      className={`${offset} inline-flex size-4 shrink-0 items-center justify-center rounded-full border ${checked ? "border-action" : "border-ink/30"}`.trim()}
    >
      {checked ? <span className="size-1.5 rounded-full bg-action" /> : null}
    </span>
  );
}

function joinIds(...ids: (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

function choiceCopyIds(uid: string, description: ReactNode | undefined, disabled: boolean | undefined, reason: ReactNode | undefined) {
  const descriptionId = description ? `${uid}-description` : undefined;
  const reasonId = disabled && reason ? `${uid}-reason` : undefined;
  return { titleId: `${uid}-title`, descriptionId, reasonId, describedBy: joinIds(descriptionId, reasonId) };
}

function ChoiceRowCopy({
  isButton,
  ids,
  title,
  description,
  disabledReason,
}: {
  isButton: boolean;
  ids: ReturnType<typeof choiceCopyIds>;
  title: ReactNode;
  description: ReactNode | undefined;
  disabledReason: ReactNode | undefined;
}) {
  return (
    <span className={isButton ? "flex min-w-0 flex-col items-center" : "flex min-w-0 flex-col gap-0.5"}>
      <span id={ids.titleId} className={isButton ? "truncate" : "text-body font-medium text-ink"} data-part="title">
        {title}
      </span>
      {ids.descriptionId ? (
        <span id={ids.descriptionId} className="text-caption text-ink-soft" data-part="description">
          {description}
        </span>
      ) : null}
      {ids.reasonId ? (
        <span id={ids.reasonId} className={isButton ? "sr-only" : "text-caption text-ink-faint"} data-part="disabled-reason">
          {disabledReason}
        </span>
      ) : null}
    </span>
  );
}

function titleAttr(node: ReactNode): string | undefined {
  return typeof node === "string" ? node : undefined;
}

/** 紧凑行的单行文字:标题优先占宽,说明 / 禁用原因紧随其后、先被截断。 */
function ChoiceLineCopy({
  ids,
  title,
  description,
  disabledReason,
}: {
  ids: ReturnType<typeof choiceCopyIds>;
  title: ReactNode;
  description: ReactNode | undefined;
  disabledReason: ReactNode | undefined;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-baseline gap-2">
      <span id={ids.titleId} className="min-w-0 truncate text-body text-ink" title={titleAttr(title)} data-part="title">
        {title}
      </span>
      {ids.descriptionId ? (
        <span id={ids.descriptionId} className="min-w-0 shrink-[99] truncate text-caption text-ink-soft" title={titleAttr(description)} data-part="description">
          {description}
        </span>
      ) : null}
      {ids.reasonId ? (
        <span id={ids.reasonId} className="min-w-0 shrink-[99] truncate text-caption text-ink-faint" title={titleAttr(disabledReason)} data-part="disabled-reason">
          {disabledReason}
        </span>
      ) : null}
    </span>
  );
}

/** 带操作的行:外框里 label 与操作区并列。 */
function ChoiceRowFrame({
  variant,
  checked,
  disabled,
  testId,
  actions,
  children,
}: {
  variant: keyof typeof ROW_FORMS;
  checked: boolean;
  disabled: boolean | undefined;
  testId: string | undefined;
  actions: ReactNode;
  children: ReactNode;
}) {
  const form = ROW_FORMS[variant];
  return (
    <div className={rowClass(form, checked, disabled, form.frame, form.frameDisabled)} data-part="choice-row" data-variant={variant} data-test-id={testId}>
      <label className={disabled ? `${form.label} opacity-60` : form.label}>{children}</label>
      <div className={form.actions} data-part="actions">
        {actions}
      </div>
    </div>
  );
}

/** label 里的圆点与文字(按钮式只有文字)。 */
function ChoiceRowBody({
  variant,
  checked,
  ...copy
}: {
  variant: ChoiceVariant;
  checked: boolean;
  ids: ReturnType<typeof choiceCopyIds>;
  title: ReactNode;
  description: ReactNode | undefined;
  disabledReason: ReactNode | undefined;
}) {
  if (variant === "button") return <ChoiceRowCopy isButton {...copy} />;
  const compact = variant === "compact";
  return (
    <>
      <ChoiceDot checked={checked} offset={compact ? "" : "mt-[3px]"} />
      {compact ? <ChoiceLineCopy {...copy} /> : <ChoiceRowCopy isButton={false} {...copy} />}
    </>
  );
}

export function ChoiceRow({ name, value, checked, onSelect, title, description, disabled, disabledReason, testId, variant = "row", actions }: ChoiceRowProps) {
  const uid = useId();
  const isButton = variant === "button";
  // 按钮式不渲染说明(胶囊只放标题)。名称只取标题:说明 / 禁用原因已在 aria-describedby 里。
  const shownDescription = isButton ? undefined : description;
  const ids = choiceCopyIds(uid, shownDescription, disabled, disabledReason);
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.checked) onSelect(value);
  };
  const rowTestId = testId ? `${testId}-row` : undefined;
  const control = (
    <>
      <input
        type="radio"
        className="sr-only"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        aria-labelledby={ids.titleId}
        aria-describedby={ids.describedBy}
        data-test-id={testId}
      />
      <ChoiceRowBody variant={variant} checked={checked} ids={ids} title={title} description={shownDescription} disabledReason={disabledReason} />
    </>
  );
  if (variant !== "button" && actions) {
    return (
      <ChoiceRowFrame variant={variant} checked={checked} disabled={disabled} testId={rowTestId} actions={actions}>
        {control}
      </ChoiceRowFrame>
    );
  }
  return (
    <label
      className={variant === "button" ? buttonClass(checked, disabled) : rowClass(ROW_FORMS[variant], checked, disabled)}
      data-part="choice-row"
      data-variant={variant}
      data-test-id={rowTestId}>
      {control}
    </label>
  );
}

export interface ChoiceOption {
  readonly value: string;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly disabled?: boolean;
  readonly disabledReason?: ReactNode;
  /** 行操作,见 `ChoiceRowProps.actions`。 */
  readonly actions?: ReactNode;
}

export interface ChoiceListProps {
  readonly options: readonly ChoiceOption[];
  /** 当前选中值;`null` / 不给表示尚未选择。纯受控、无内部状态:单独使用必须同时给 `value` + `onChange`;作 `Form.Item` 子节点时由其注入。 */
  readonly value?: string | null;
  readonly onChange?: (value: string) => void;
  /** `list`(缺省):纵向排列;`grid`:按 `columns` 分列,容器窄于 28rem 时单列。 */
  readonly layout?: ChoiceLayout;
  /** `layout="grid"` 的列数,缺省 2。 */
  readonly columns?: ChoiceColumns;
  /** `row`(缺省):整行「圆点 + 标题 + 说明」;`compact`:无框单行、行间无缝;`button`:紧凑描边胶囊,不渲染说明。 */
  readonly variant?: ChoiceVariant;
  /** 落到组根(`Form.Item` 注入,校验失败滚动定位)。 */
  readonly id?: string;
  readonly "aria-describedby"?: string;
  /** 校验失败:组上写 aria-invalid(`Form.Item` 注入)。 */
  readonly "aria-invalid"?: boolean | "true" | "false";
  /** 必填:组上写 aria-required(radiogroup 允许;`FieldChoiceList` 从 Field / `Form.Item` 注入)。 */
  readonly "aria-required"?: boolean | "true" | "false";
  /** 原生 radio 的 name,缺省自动生成。 */
  readonly name?: string;
  /** 整组禁用。 */
  readonly disabled?: boolean;
  /** 组的读屏名;与 `aria-labelledby` 都不给时用文案 `group`。 */
  readonly "aria-label"?: string;
  readonly "aria-labelledby"?: string;
  readonly labels?: Partial<ChoiceListLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  readonly locale?: UiLocale;
  readonly className?: string;
  /** 组的 data-test-id;每行 radio 为 `${testId}-${value}`,整行为 `${testId}-${value}-row`。 */
  readonly testId?: string;
}

export type ChoiceColumns = 2 | 3 | 4;

// 静态类名(Tailwind 需要字面量):2 列在容器 ≥ 28rem(@md)分列,3 / 4 列 ≥ 32rem(@lg),手机宽度单列。
// 28 / 32 是 Tailwind 容器查询缺省值,与 `BREAKPOINTS_REM.choiceGrid` 同值,`breakpoints.test.ts` 核对。
const GRID_COLUMNS_CLASS: Record<ChoiceColumns, string> = {
  2: "grid grid-cols-1 gap-2 @md:grid-cols-2",
  3: "grid grid-cols-1 gap-2 @lg:grid-cols-3",
  4: "grid grid-cols-1 gap-2 @lg:grid-cols-4",
};

function groupClass(layout: ChoiceLayout, columns: ChoiceColumns, variant: ChoiceVariant): string {
  if (layout === "grid") return GRID_COLUMNS_CLASS[columns];
  if (variant === "button") return "flex flex-wrap gap-2";
  return variant === "compact" ? "flex flex-col" : "flex flex-col gap-2";
}

function groupLabel(labelledBy: string | undefined, ariaLabel: string | undefined, fallback: string) {
  return labelledBy ? ariaLabel : (ariaLabel ?? fallback);
}

/** aria 布尔:真才写 `true`,假不输出(保持 DOM 干净)。 */
function ariaTrue(value: boolean | "true" | "false" | undefined): true | undefined {
  if (value === true || value === "true") return true;
  return undefined;
}

function groupSurfaceClass(layout: ChoiceLayout, columns: ChoiceColumns, variant: ChoiceVariant, grid: boolean, className: string) {
  return `${groupClass(layout, columns, variant)} ${grid ? "" : className}`.trim();
}

function wrapIfGrid(grid: boolean, className: string, group: ReactNode) {
  if (!grid) return group;
  return (
    <div className={`@container w-full min-w-0 ${className}`.trim()} data-part="choice-list">
      {group}
    </div>
  );
}

function ChoiceListRows({
  options,
  name,
  value,
  onSelect,
  variant,
  disabled,
  testId,
}: {
  options: readonly ChoiceOption[];
  name: string;
  value: string | null | undefined;
  onSelect: (next: string) => void;
  variant: ChoiceVariant;
  disabled: boolean | undefined;
  testId: string | undefined;
}) {
  return options.map((option) => (
    <ChoiceRow
      key={option.value}
      name={name}
      value={option.value}
      checked={option.value === value}
      onSelect={onSelect}
      variant={variant}
      title={option.title}
      description={option.description}
      disabled={Boolean(disabled || option.disabled)}
      disabledReason={option.disabledReason}
      actions={option.actions}
      testId={testId ? `${testId}-${option.value}` : undefined}
    />
  ));
}

/** 单选行组:role=radiogroup;列表纵向 / 网格分列 / 紧凑单行 / 按钮式胶囊。 */
export function ChoiceList({
  options,
  value,
  onChange,
  name,
  disabled,
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  "aria-required": required,
  id,
  layout = "list",
  columns = 2,
  variant = "row",
  labels,
  locale,
  className = "",
  testId,
}: ChoiceListProps) {
  const text = useDefaultLabels<Required<ChoiceListLabels>>(CHOICE_LIST_LABEL_CATALOG, labels, locale);
  const autoName = useId();
  const grid = layout === "grid";
  const group = (
    <div
      role="radiogroup"
      id={id}
      aria-label={groupLabel(labelledBy, ariaLabel, text.group)}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={ariaTrue(invalid)}
      aria-required={ariaTrue(required)}
      aria-disabled={disabled || undefined}
      className={groupSurfaceClass(layout, columns, variant, grid, className)}
      data-layout={layout}
      data-test-id={testId}
    >
      <ChoiceListRows
        options={options}
        name={name ?? autoName}
        value={value}
        onSelect={(next) => onChange?.(next)}
        variant={variant}
        disabled={disabled}
        testId={testId}
      />
    </div>
  );
  // 仅网格包一层 @container(container-type 让元素忽略内容宽度,列表 / 按钮行若也包会在收缩容器里塌成 0 宽)。
  return wrapIfGrid(grid, className, group);
}
