"use client";

/**
 * `Field` 的两种版式(标签在上 / 标签在左)与共用零件:标签行、控件槽、提示 / 错误 / 说明。
 * 单独成文件只为控制 field.tsx 的规模;对外一律从 `./field` 取。
 */
import type { ReactNode } from "react";

import type { ControlSize } from "../control-size";
import { CONTROL_SIZE_MIN_HEIGHT_CLASS } from "../control-size-tokens";
import type { FieldProps } from "./field";
import type { FieldControlContextValue, FieldErrorDisplay } from "./field-context";
import { useFieldErrorTip, type FieldTipMessages } from "./field-error-tip";
import { FieldHelp } from "./field-help";
import { FieldLabel } from "./field-label";
import { FormGridScope, FormulaTermProvider, type FormGridCellProps } from "./form-grid-frame";

export interface FieldWiring {
  /** `help` 正文节点的 id;没有 help 时 undefined。 */
  helpId?: string;
  /** `<label htmlFor>`:控件登记的 id 优先;未登记时原生控件 / 组件按预期 id(SSR 首帧即可关联)。 */
  labelFor?: string;
  /** 控件登记为不可被 `<label for>` 关联(分组控件):标签画成纯文字。 */
  labelPlain: boolean;
  /** 必填且控件写不了 `aria-required` 时,标签里补的读屏文字(「必填」);其余 undefined。 */
  requiredText?: string;
  hintId?: string;
  warningId?: string;
  errorId?: string;
  descriptionId?: string;
  control: ReactNode;
  context: FieldControlContextValue;
}

export type FieldViewProps = FieldProps & {
  wiring: FieldWiring;
  /** 栅格里是跨度类;栅格外是纵向节奏类(`FIELD_STACK_CLASS`)。带前导空格,空串表示没有。 */
  spanClass: string;
  /** 栅格格子的跨度属性(`data-form-span`,巡检读),展开到根节点;不在栅格里为空。 */
  cellData: Omit<FormGridCellProps, "className">;
  /**
   * 无标签时的空标签带类;undefined = 不留。只在栅格格子可能与带标签的兄弟同行时留(控件顶边对齐),
   * 实际占整行的布局下收起:`full` 不留,其余跨度在栅格单列(< 30rem)或所在视觉行没有带标签的格子(栅格写 `data-form-row-unlabeled`)时隐藏
   * —— 见 field.tsx `LABEL_BAND_CLASS` 与 `form-grid-frame.tsx` 的 `useFormGridUnlabeledRows`。
   */
  labelBand?: string;
  resolvedSize: ControlSize;
  hiddenLabel?: boolean;
  /** 已解析的错误显示方式(见 field.tsx `errorDisplayOf`):`tooltip` 时错误 / 提示 / 说明都不进消息行,改挂在控件槽上浮出。 */
  errorDisplay: FieldErrorDisplay;
};

/**
 * 标签→控件间距走 `--ui-field-gap`:它随「行距」偏好整体切换(见 theme.css),所以一处设置就能收紧 / 放开全站表单的纵向节奏。
 * 控件高度与圆角不在其列。兜底 8px 只服务没引 theme.css 的宿主(不塌成 0)。
 */
const FIELD_GAP = "gap-[var(--ui-field-gap,8px)]";

/** 控件槽最小高 = 当前控件尺寸 16 / 24 / 32 / 40px(`CONTROL_SIZE_MIN_HEIGHT_CLASS`);槽内垂直居中,Switch / 勾选这类矮控件因此与同行输入框同一条中线。 */

/** start 标签带:并排(`field-cols`)时与控件槽同高,文字与控件首行垂直居中。 */
const START_BAND_CLASS: Record<ControlSize, string> = {
  "2xs": "field-cols:min-h-4 pointer-coarse:field-cols:min-h-6",
  sm: "field-cols:min-h-6",
  md: "field-cols:min-h-8",
  lg: "field-cols:min-h-10",
};

/** start 版式的三个子节点在字段太窄时各占整行(纵向堆叠 = 标签在上),并排时标签占第一列、控件与消息落第二列。 */
const START_STACKED_CELL = "col-span-2 field-cols:col-span-1";
const START_CONTROL_CELL = ` ${START_STACKED_CELL} field-cols:col-start-2`;

/**
 * 标签文字的截断层:单行截断由这一层裁切,省略号用的是这一层的字体与颜色 —— 所以标签字号 / 颜色写在这里
 * (与里面 `FieldLabel` 的相同),「…」才与文字同号同色。
 */
const LABEL_TEXT_CLASS = "min-w-0 truncate text-label text-ink-soft";

/** 标签元素:控件不可被关联(分组控件)时画成纯文字 `span`,其余为 `<label for>`。 */
export function LabelElement({ labelFor, plain, id, className, title, children }: { labelFor?: string; plain: boolean; id?: string; className?: string; title?: string; children: ReactNode }) {
  if (plain) {
    return (
      <span id={id} className={className} title={title}>
        {children}
      </span>
    );
  }
  return (
    <label htmlFor={labelFor} id={id} className={className} title={title}>
      {children}
    </label>
  );
}

/** 标签后的附属节点:`help` 的 ?(在前)+ 宿主自定义的 `info`。 */
export function LabelExtras({ label, help, helpId, info, labels, locale, testId }: Pick<FieldProps, "label" | "help" | "info" | "labels" | "locale" | "testId"> & { helpId?: string }) {
  return (
    <>
      {help && helpId ? (
        <FieldHelp label={label} descriptionId={helpId} labels={labels} locale={locale} testId={testId ? `${testId}-help` : undefined}>
          {help}
        </FieldHelp>
      ) : null}
      {info}
    </>
  );
}

function stringTitle(label: ReactNode): string | undefined {
  return typeof label === "string" ? label : undefined;
}

interface MessagesProps {
  hint?: ReactNode;
  warning?: ReactNode;
  error?: ReactNode;
  description?: ReactNode;
  hintId?: string;
  warningId?: string;
  errorId?: string;
  descriptionId?: string;
  className?: string;
}

/**
 * 错误优先于警告、警告优先于提示(同一位置,让位的不渲染)。提示走 ink-soft(7.58:1),警告走 status-pending-ink,错误走 signal-ink(6.47:1),
 * 都在 AA 之上;说明句始终可见(错误行之后),可折行。
 */
function FieldMessages({ hint, warning, error, description, hintId, warningId, errorId, descriptionId, className = "" }: MessagesProps) {
  return (
    <>
      {hint && !warning && !error && <span id={hintId} className={`text-caption text-ink-soft${className}`}>{hint}</span>}
      {warning && !error && <span id={warningId} className={`text-caption text-[rgb(var(--status-pending-ink))]${className}`} data-part="field-warning">{warning}</span>}
      {error && <span id={errorId} className={`text-caption text-[rgb(var(--signal-ink))]${className}`} data-part="field-error">{error}</span>}
      {description && <span id={descriptionId} className={`text-caption text-ink-soft${className}`} data-part="field-description">{description}</span>}
    </>
  );
}

/**
 * 消息槽(top 与 start 两种版式共用;start 版式落在控件列)。提示贴控件 4px(无论 `--ui-field-gap` 多大)。
 * 没有提示 / 错误 / 说明时不渲染,也不为别的字段预留空行;有错误行时槽至少一行(18px)高,只撑高报错的那个字段。
 * 浮出式消息(`errorDisplay="tooltip"`)不进这里(见 `splitMessages`),整槽不渲染、不占高。
 */
/** 消息槽贴控件 4px:纵向栈里抵掉 `--ui-field-gap` 的多余部分(算式行里没有这段行距,由 `formula-row-term.tsx` 传 `mt-1`)。 */
const MESSAGE_OFFSET_CLASS = "-mt-[calc(var(--ui-field-gap,8px)_-_4px)]";

export function MessageSlot({ slotClassName = "", offsetClass = MESSAGE_OFFSET_CLASS, ...messages }: MessagesProps & { slotClassName?: string; offsetClass?: string }) {
  const filled = Boolean(messages.hint || messages.warning || messages.error || messages.description);
  if (!filled) return null;
  const errorLine = messages.error ? " min-h-[1.125rem]" : "";
  return (
    <div className={`${offsetClass} flex flex-col gap-0.5${errorLine}${slotClassName}`} data-part="field-messages">
      <FieldMessages {...messages} />
    </div>
  );
}

interface TopLabelRowProps {
  label?: ReactNode;
  required?: boolean;
  requiredText?: string;
  labelBand?: string;
  labelFor?: string;
  plain: boolean;
  labelId?: string;
  extras: ReactNode;
  hasExtras: boolean;
}

/**
 * top 版式的标签行:一行高(24px),单行截断(悬停看全文),长短不一的标签因此不会把同一行的控件顶歪。
 * 栅格里与带标签的兄弟同行的字段没有标签也留这一行(空位),同行字段的控件顶边始终对齐;实际占整行、所在行没有带标签格子的字段与栅格外的字段没有标签就不占位。
 */
export function TopLabelRow({ label, required, requiredText, labelBand, labelFor, plain, labelId, extras, hasExtras }: TopLabelRowProps) {
  if (!label) return labelBand ? <div aria-hidden="true" className={labelBand} data-part="field-label-band" /> : null;
  return (
    <div className="flex h-6 min-w-0 items-center gap-1" data-part="field-label" data-label-band="fixed">
      <LabelElement labelFor={labelFor} plain={plain} id={labelId} className={LABEL_TEXT_CLASS} title={stringTitle(label)}>
        <FieldLabel required={required} requiredText={requiredText}>{label}</FieldLabel>
      </LabelElement>
      {hasExtras ? <span className="inline-flex shrink-0 items-center gap-1">{extras}</span> : null}
    </div>
  );
}

export function SrOnlyLabel({ label, required, requiredText, labelFor, plain, labelId }: Pick<TopLabelRowProps, "label" | "required" | "requiredText" | "labelFor" | "plain" | "labelId">) {
  if (!label) return null;
  return (
    <div className="sr-only" data-part="field-label" data-label-band="hidden">
      <LabelElement labelFor={labelFor} plain={plain} id={labelId}>
        <FieldLabel required={required} requiredText={requiredText}>{label}</FieldLabel>
      </LabelElement>
    </div>
  );
}

interface ControlSlotProps {
  size: ControlSize;
  className?: string;
  /** 浮出式消息(`errorDisplay="tooltip"`):挂在本槽上悬停 / 聚焦浮出;inline 时不给。 */
  tip?: FieldTipMessages;
  testId?: string;
  children: ReactNode;
}

/**
 * 浮出式警告的提醒(`data-tip="warning"`,见 field-error-tip.tsx;中性提示 / 说明没有):控件槽描 1px 警示色(`--status-pending`)描边,
 * 内缩 1px 压在控件自己的边框上、随控件圆角 —— 与错误红框同一几何,不占版面。完整字面量,Tailwind 才扫得到。
 */
const TIP_CUE_CLASS =
  "data-[tip=warning]:rounded-[var(--radius-control)] data-[tip=warning]:outline-1 data-[tip=warning]:-outline-offset-1 " +
  "data-[tip=warning]:outline-solid data-[tip=warning]:outline-[rgb(var(--status-pending))]";

/**
 * 控件槽:最小高 = 控件尺寸,内容垂直居中、横向铺满(单列网格,子项默认拉伸);Switch / 勾选自带 `justify-self-start`。
 * 槽内重置栅格上下文(`FormGridScope value={false}`):复合控件(RepeatableRows、明细表、宿主自排的一组)里的 Field / FormField
 * 不再当父栅格的格子 —— 不留标签带、不取跨度类。控件里再放 FormGrid / FormSection 会重新打开自己的栅格。
 * 浮出式消息的读屏节点(视觉隐藏、绝对定位,不占栅格格子)与浮层(portal)跟在槽后,同一层 Fragment:报错 / 消错不重挂控件。
 */
export function ControlSlot({ size, className = "", tip: messages, testId, children }: ControlSlotProps) {
  const tip = useFieldErrorTip(messages ?? null, testId ? `${testId}-error-tip` : undefined);
  return (
    <>
      <div ref={tip.anchorRef} className={`grid min-w-0 grid-cols-[minmax(0,1fr)] items-center ${CONTROL_SIZE_MIN_HEIGHT_CLASS[size]} ${TIP_CUE_CLASS}${className}`} data-part="field-control" data-tip={tip.cue} {...(tip.handlers ?? {})}>
        <FormGridScope value={false}>
          <FormulaTermProvider value={null}>{children}</FormulaTermProvider>
        </FormGridScope>
      </div>
      {tip.node}
    </>
  );
}

/**
 * 按错误显示方式分派消息:`inline` 原样进控件下方的消息行;`tooltip` 时提示 / 警告 / 错误 / 说明全部交控件槽浮出,
 * 消息行整个不渲染 —— 紧凑行里的格子不因消息出现、消失或互相让位而变高。
 */
export function splitMessages(props: FieldViewProps): { messages: MessagesProps; slot: Pick<ControlSlotProps, "tip" | "testId"> } {
  const { hint, warning, error, description, errorDisplay, wiring } = props;
  const ids = { hintId: wiring.hintId, warningId: wiring.warningId, errorId: wiring.errorId, descriptionId: wiring.descriptionId };
  const all = { hint, warning, error, description, ...ids };
  if (errorDisplay === "inline") return { messages: all, slot: {} };
  return { messages: {}, slot: { tip: all, testId: props.testId } };
}

/**
 * hidden 版式的根:标签 sr-only(绝对定位,不占栅格格子);有 ? / info 时控件右侧一列放它们。
 * 控件与 top 版式处在同一位置、同一层包装(第二个子节点 = 控件槽),版式切换不重挂控件。
 */
function hiddenRootClass(hasExtras: boolean): string {
  const columns = hasExtras ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-1";
  return `grid min-w-0 ${columns} items-center gap-x-1 gap-y-[var(--ui-field-gap,8px)]`;
}

export function FieldTop(props: FieldViewProps) {
  const { label, help, info, labels, locale, required, className = "", spanClass, cellData, labelBand, testId, wiring, hiddenLabel, resolvedSize } = props;
  const { labelFor, control } = wiring;
  const extras = <LabelExtras label={label} help={help} helpId={wiring.helpId} info={info} labels={labels} locale={locale} testId={testId} />;
  const hasExtras = Boolean(help || info);
  const { messages, slot } = splitMessages(props);
  if (hiddenLabel) {
    return (
      <div className={`${hiddenRootClass(hasExtras)} ${className}${spanClass}`} data-part="field" data-label-placement="hidden" {...cellData} data-test-id={testId}>
        <SrOnlyLabel label={label} required={required} requiredText={wiring.requiredText} labelFor={labelFor} plain={wiring.labelPlain} labelId={wiring.context.labelId} />
        <ControlSlot size={resolvedSize} {...slot}>{control}</ControlSlot>
        {hasExtras ? <span className="inline-flex shrink-0 items-center gap-1">{extras}</span> : null}
        <FieldMessages {...messages} className=" col-span-full" />
      </div>
    );
  }
  return (
    <div className={`flex min-w-0 flex-col ${FIELD_GAP} ${className}${spanClass}`} data-part="field" {...cellData} data-test-id={testId}>
      <TopLabelRow label={label} required={required} requiredText={wiring.requiredText} labelBand={labelBand} labelFor={labelFor} plain={wiring.labelPlain} labelId={wiring.context.labelId} extras={extras} hasExtras={hasExtras} />
      <ControlSlot size={resolvedSize} {...slot}>{control}</ControlSlot>
      <MessageSlot {...messages} />
    </div>
  );
}

/**
 * start 版式的标签列宽:缺省 8rem(8 个汉字 + 星号 + ?);FormLayout 按 `labelWidth` 档(6 / 8 / 10rem)写 `--easy-form-label-width`。
 * 根永远是「标签列 + 控件列」两列网格,并且是尺寸容器(`easy-field-start`,`w-full`:放进按内容收缩的 flex / `w-fit` 里也按可用宽判断;
 * 容器查询不能作用于容器自身,所以列模板写在根上、并排与否由子节点的 `field-cols` 决定)。标签列 `minmax(0, 标签宽)`:
 * 有余量时取满标签宽,字段比标签列还窄时(窄侧栏 / 浮层、堆叠态)跟着收窄,不再有 8rem 硬底溢出。字段**自身**宽放不下「最宽标签列 + 间距 + 控件列最小宽」
 * (`BREAKPOINTS_REM.fieldStartTwoColumns`)或工作区是手机宽度时,三个子节点各占整行 = 标签回落到上方(`field-cols` 变体,见 theme.css);
 * 放得下才标签右对齐并排。不论字段在不在 FormGrid 里、父容器多窄,控件列都不会被标签列挤没。
 */
const START_ROOT = `easy-field-start grid w-full min-w-0 grid-cols-[minmax(0,var(--easy-form-label-width,8rem))_minmax(0,1fr)] ${FIELD_GAP} gap-x-3`;

/**
 * 标签在左:标签带最小高 = 控件槽高,文字与控件首行垂直居中;提示 / 错误落在控件列下方,不在标签下。
 * 栅格里与 top 版式一样预留一行消息槽:同一行某个字段报错不把整行撑高。
 */
export function FieldStart(props: FieldViewProps) {
  const { label, help, info, labels, locale, required, className = "", spanClass, cellData, resolvedSize, testId, wiring } = props;
  const { labelFor, control } = wiring;
  const { messages, slot } = splitMessages(props);
  return (
    <div className={`${START_ROOT} ${className}${spanClass}`} data-part="field" data-label-placement="start" {...cellData} data-test-id={testId}>
      {label && (
        <div className={`${START_STACKED_CELL} flex min-h-6 min-w-0 items-center gap-1 field-cols:justify-end field-cols:self-start ${START_BAND_CLASS[resolvedSize]}`} data-part="field-label">
          <LabelElement labelFor={labelFor} plain={wiring.labelPlain} id={wiring.context.labelId} className={LABEL_TEXT_CLASS} title={stringTitle(label)}>
            <FieldLabel required={required} requiredText={wiring.requiredText}>{label}</FieldLabel>
          </LabelElement>
          {help || info ? (
            <span className="inline-flex shrink-0 items-center gap-1">
              <LabelExtras label={label} help={help} helpId={wiring.helpId} info={info} labels={labels} locale={locale} testId={testId} />
            </span>
          ) : null}
        </div>
      )}
      <ControlSlot size={resolvedSize} className={START_CONTROL_CELL} {...slot}>
        {control}
      </ControlSlot>
      <MessageSlot {...messages} slotClassName={START_CONTROL_CELL} />
    </div>
  );
}
