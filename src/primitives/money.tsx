import type { ReactNode } from "react";

import { AmountScaleGate } from "../amount-scale-gate";
import { roundDecimal } from "../decimal-round";
import { formatMoney, formatReadableMoney, resolveMoneyDecimals, toFiniteNumber, type FormatMoneyOptions, type MoneyDecimals, type NumericInput } from "../format";
import { joinClass, ReadableBelow, ReadableInline } from "./readable-below";

export type MoneySign = "negative" | "zero" | "positive";

export interface MoneyProps {
  value: NumericInput;
  currency?: FormatMoneyOptions["currency"];
  /** 紧凑显示(万 / 亿);完整金额放进 title。 */
  compact?: boolean;
  /** 小数位,默认 2;函数形式 `(currency, value) => number`(如外币单价 3–4 位)。 */
  decimals?: MoneyDecimals;
  /** 计价单位(如 `/kg`),弱化色紧跟金额,计入可读文本;占位时不显示。 */
  unit?: ReactNode;
  /** 0 的显示方式:默认 `"show"`(渲染 0)。`"fallback"` 时 0 显示占位;null / 无法解析始终是占位。 */
  zero?: "show" | "fallback";
  /** 无法解析(或 zero="fallback" 的 0)时的占位,默认 `—`。 */
  fallback?: string;
  /** "always" 时正数前加 `+`(增减额);负数始终用真正的减号。 */
  sign?: "auto" | "always";
  /** 汇率说明,如「按 7.10 折算」。 */
  fxNote?: ReactNode;
  fxNotePlacement?: "inline" | "below";
  /**
   * 主显示口径:默认 `"exact"`(主文精确值,次要为万 / 亿换算提示);`"readable"` 时主文为万 / 亿(不加「≈」),
   * 次要文字为精确值。不足 1 万、非中文或账号关了「万/亿换算显示」时一律只显示精确值。
   */
  primary?: "exact" | "readable";
  /**
   * 万 / 亿量级与精确值的配对放法(仅中文环境且 ≥ 1万):`"below"` 次要文字在主值下方一行小字弱化色(对齐跟随父级 text-align),
   * `"inline"` 次要文字同基线紧跟主值之后(放不下才折到下方,不撑高 StatCard),`"title"` 放进悬停 title。
   * 开了 `compact` 时不生效;账号在「外观」里关了「万/亿换算显示」(`AmountScaleProvider`)时只显示精确值。
   */
  readable?: "below" | "title" | "inline";
  locale?: string;
  className?: string;
  testId?: string;
}

const DEFAULT_FALLBACK = "—";

/** 按显示精度判断符号 —— `-0.001` 两位小数显示为 0,不算负数。 */
function signOf(n: number, decimals: number): MoneySign {
  const rounded = roundDecimal(n, decimals);
  if (rounded === 0) return "zero";
  return rounded < 0 ? "negative" : "positive";
}

interface AmountView {
  text: string;
  sign: MoneySign | null;
  title?: string;
  /** 主文对读屏与拖选复制隐藏(primary="readable" 且次要精确值可见时,由次要文字提供精确值)。 */
  ariaHidden?: boolean;
  /** 读屏与复制专用精确内容(primary="readable" 且次要只在 title 时,视觉主文隐藏、只念 / 复制精确值一次)。 */
  srNode?: ReactNode;
}

interface ResolvedMoney {
  plain: AmountView;
  placement?: "below" | "title" | "inline";
  readablePrimary: boolean;
  readableText?: string;
  exactTitle?: string;
  exactNode?: ReactNode;
}

function resolveReadable(
  shown: number,
  prefix: string,
  full: string,
  props: MoneyProps,
): Omit<ResolvedMoney, "plain"> {
  const readablePrimary = props.primary === "readable";
  const placement = props.compact ? undefined : (props.readable ?? (readablePrimary ? "title" : undefined));
  if (!placement) return { readablePrimary: false };
  const formatted = formatReadableMoney(shown, {
    locale: props.locale,
    currency: readablePrimary ? props.currency : undefined,
    primary: readablePrimary,
    approx: !readablePrimary,
  });
  if (formatted === null) return { readablePrimary: false };
  const exactTitle = typeof props.unit === "string" ? `${full}${props.unit}` : full;
  const exactNode = hasNode(props.unit) ? (
    <>
      {full}
      {props.unit}
    </>
  ) : (
    full
  );
  return { placement, readablePrimary, readableText: `${prefix}${formatted}`, exactTitle, exactNode };
}

function resolve(props: MoneyProps): ResolvedMoney {
  const fallback = props.fallback ?? DEFAULT_FALLBACK;
  const n = toFiniteNumber(props.value);
  if (n === null) return { plain: { text: fallback, sign: null }, readablePrimary: false };
  const decimals = resolveMoneyDecimals(props.decimals, props.currency, n);
  const sign = signOf(n, decimals);
  if (sign === "zero" && props.zero === "fallback") return { plain: { text: fallback, sign: null }, readablePrimary: false };
  const base = { decimals, currency: props.currency, locale: props.locale };
  const prefix = sign === "positive" && props.sign === "always" ? "+" : "";
  const text = `${prefix}${formatMoney(n, { ...base, compact: props.compact })}`;
  const full = `${prefix}${formatMoney(n, base)}`;
  const plain: AmountView = { text, sign, title: props.compact && full !== text ? full : undefined };
  return { plain, ...resolveReadable(roundDecimal(n, decimals), prefix, full, props) };
}

function hasNode(note: ReactNode): boolean {
  return note !== undefined && note !== null && note !== false;
}

/** 金额本体;没有汇率说明时 testId / className 落在它身上。 */
function Amount({ view, unit, testId, className }: { view: AmountView; unit?: ReactNode; testId?: string; className?: string }) {
  const { text, sign, title, ariaHidden, srNode } = view;
  const base = joinClass(sign === null ? "tabular-nums whitespace-nowrap text-ink-faint" : "tabular-nums whitespace-nowrap", ariaHidden ? "select-none" : undefined);
  const unitNode =
    sign !== null && hasNode(unit) ? (
      <span data-part="money-unit" className="text-ink-faint">
        {unit}
      </span>
    ) : null;
  return (
    <span
      data-part="money"
      data-sign={sign ?? undefined}
      data-fallback={sign === null ? "" : undefined}
      aria-hidden={ariaHidden || undefined}
      title={title}
      data-test-id={testId}
      className={joinClass(base, className)}
    >
      {srNode ? (
        <>
          <span aria-hidden="true" className="select-none">
            {text}
            {unitNode}
          </span>
          <span className="sr-only">{srNode}</span>
        </>
      ) : (
        <>
          {text}
          {unitNode}
        </>
      )}
    </span>
  );
}

interface WithReadableProps {
  placement: "below" | "inline";
  view: AmountView;
  secondary: ReactNode;
  hintAriaHidden?: boolean;
  groupTitle?: string;
  props: MoneyProps;
}

function MainWithFx({ view, props, inline }: { view: AmountView; props: MoneyProps; inline: boolean }) {
  const fx = hasNode(props.fxNote);
  const note = <span data-part="money-fx-note" className="text-caption text-ink-faint">{props.fxNote}</span>;
  const below = props.fxNotePlacement === "below";
  if (inline && fx && below) {
    return (
      <span className="inline-flex flex-col items-end">
        <Amount view={view} unit={props.unit} />
        {note}
      </span>
    );
  }
  const inlineNote = fx && !below ? <> {note}</> : null;
  return (
    <>
      <span className="whitespace-nowrap">
        <Amount view={view} unit={props.unit} />
        {inlineNote}
      </span>
      {fx && below ? note : null}
    </>
  );
}

/** 主金额 + 次要文字(下方或同基线);有汇率说明时照常放在金额旁或金额下。 */
function WithReadable({ placement, view, secondary, hintAriaHidden, groupTitle, props }: WithReadableProps) {
  const content = <MainWithFx view={view} props={props} inline={placement === "inline"} />;
  if (placement === "inline") {
    return (
      <ReadableInline group="money-group" part="money-readable" hint={secondary} hintAriaHidden={hintAriaHidden} title={groupTitle} testId={props.testId} className={props.className}>
        {content}
      </ReadableInline>
    );
  }
  return (
    <ReadableBelow group="money-group" part="money-readable" hint={secondary} hintAriaHidden={hintAriaHidden} testId={props.testId} className={props.className}>
      {content}
    </ReadableBelow>
  );
}

/** 金额与次要文字组合(仅在 AmountScaleGate 开启时渲染)。 */
function renderScaled(resolved: ResolvedMoney, props: MoneyProps) {
  const { plain, placement, readablePrimary, readableText = "", exactTitle = "", exactNode = "" } = resolved;
  if (!readablePrimary) {
    if (placement === "title") return <PlainMoney view={{ ...plain, title: readableText }} props={props} />;
    return <WithReadable placement={placement!} view={plain} secondary={readableText} hintAriaHidden props={props} />;
  }
  const mainView: AmountView = { text: readableText, sign: plain.sign };
  if (placement === "title") return <PlainMoney view={{ ...mainView, title: exactTitle, srNode: exactNode }} props={props} />;
  return (
    <WithReadable
      placement={placement!}
      view={{ ...mainView, ariaHidden: true }}
      secondary={exactNode}
      groupTitle={placement === "inline" ? exactTitle : undefined}
      props={props}
    />
  );
}

/**
 * 金额展示:等宽数字、不换行。负数默认不着色(颜色是宿主的语义选择),
 * 通过 `data-sign` 暴露正负零,宿主自行加样式。
 */
export function Money(props: MoneyProps) {
  const resolved = resolve(props);
  const plain = <PlainMoney view={resolved.plain} props={props} />;
  if (!resolved.placement || resolved.readableText === undefined) return plain;
  // 账号关了「万/亿换算显示」时原样显示精确值;本组件不读上下文,由 AmountScaleGate 二选一。
  return (
    <AmountScaleGate off={plain} locale={props.locale}>
      {renderScaled(resolved, props)}
    </AmountScaleGate>
  );
}

/** 不带量级提示的金额(可带汇率说明)。 */
function PlainMoney({ view, props }: { view: AmountView; props: MoneyProps }) {
  // 占位(无效值 / 0 显示为「—」)时不再带汇率说明:没有金额可折算。
  if (view.sign === null || !hasNode(props.fxNote)) return <Amount view={view} unit={props.unit} testId={props.testId} className={props.className} />;
  const layout = props.fxNotePlacement === "below" ? "inline-flex flex-col items-end" : "inline-flex items-baseline gap-1";
  return (
    <span data-part="money-group" data-test-id={props.testId} className={joinClass(layout, props.className)}>
      <Amount view={view} unit={props.unit} />
      <span data-part="money-fx-note" className="text-caption text-ink-faint">
        {props.fxNote}
      </span>
    </span>
  );
}
