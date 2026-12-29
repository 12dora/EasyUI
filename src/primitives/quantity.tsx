import type { ReactNode } from "react";

import { roundDecimal } from "../decimal-round";
import { clampDecimals, formatQuantity, formatReadableWeight, toFiniteNumber, type NumericInput, type ReadableWeightFrom } from "../format";
import { WeightScaleGate } from "../weight-scale-gate";
import { joinClass, ReadableBelow, ReadableInline } from "./readable-below";

export interface QuantityProps {
  value: NumericInput;
  /** 单位(吨 / 件),淡色小字接在数字后;解析不出数字时不显示。 */
  unit?: string;
  /** 最多几位小数,缺省按 `formatQuantity`(3 位,只写有效小数)。 */
  decimals?: number;
  /**
   * 显示值是重量时给出它的单位(`"kg"` / `"t"`),吨 / 万吨提示才可能出现;不给(件数、体积、里程、百分比)**永远没有提示**。
   * 传的是**显示出来**的那个单位:千克合计显示成吨就传 `"t"`。
   */
  weight?: ReadableWeightFrom;
  /**
   * 主显示口径:默认 `"exact"`(主文精确值,次要为吨 / 万吨换算提示);`"readable"` 时主文为吨 / 万吨(不加「≈」),
   * 次要文字为精确值(含原单位)。未传 `weight`、不足阈值、非中文或账号关了「重量换算显示」时一律只显示精确值。
   */
  primary?: "exact" | "readable";
  /**
   * 吨 / 万吨量级与精确值的配对放法(仅中文环境、`weight` 已给、显示值 ≥ 1 吨(已是吨的 ≥ 1 万吨)):
   * `"below"` 次要文字在主值下方一行小字弱化色(对齐跟随父级 text-align),`"inline"` 同基线紧跟主值(放不下才折到下方,不撑高 StatCard),
   * `"title"` 放进悬停 title。账号在「外观」里关了「重量换算显示」(`WeightScaleProvider`)时只显示精确值。
   */
  readable?: "below" | "title" | "inline";
  /** 无法解析时的占位,缺省 `—`。 */
  fallback?: string;
  locale?: string;
  className?: string;
  testId?: string;
}

const DEFAULT_FALLBACK = "—";

interface QuantityCellProps {
  valueText: string;
  unit?: string;
  title?: string;
  ariaHidden?: boolean;
  srText?: string;
  testId?: string;
  className?: string;
}

/** 数量本体:数字 + 淡色小字单位;`title` 放悬停提示。 */
function QuantityCell({ valueText, unit, title, ariaHidden, srText, testId, className }: QuantityCellProps) {
  const body = (
    <>
      <span data-part="quantity-value">{valueText}</span>
      {unit ? (
        <span data-part="quantity-unit" className="ml-1 text-caption text-ink-faint">
          {unit}
        </span>
      ) : null}
    </>
  );
  const base = joinClass("whitespace-nowrap tabular-nums", ariaHidden ? "select-none" : undefined);
  return (
    <span
      data-part="quantity-cell"
      aria-hidden={ariaHidden || undefined}
      title={title}
      data-test-id={testId}
      className={joinClass(base, className)}
    >
      {srText ? (
        <>
          <span aria-hidden="true" className="select-none">{body}</span>
          <span className="sr-only">{srText}</span>
        </>
      ) : (
        body
      )}
    </span>
  );
}

/** 把 `formatReadableWeight(..., { approx: false })` 返回的「数字 单位」拆成数值与单位两段。 */
function splitReadableWeight(text: string): { valueText: string; unit?: string } {
  const index = text.lastIndexOf(" ");
  if (index === -1) return { valueText: text };
  return { valueText: text.slice(0, index), unit: text.slice(index + 1) };
}

interface ScaledQuantityView {
  placement: "below" | "title" | "inline";
  readablePrimary: boolean;
  exactValue: string;
  exactFull: string;
  readableStr: string;
  props: QuantityProps;
}

function wrapPlacement(
  placement: "below" | "inline",
  hint: string,
  cell: ReactNode,
  opts: { hintAriaHidden?: boolean; title?: string; testId?: string; className?: string },
) {
  if (placement === "inline") {
    return (
      <ReadableInline group="quantity-group" part="quantity-readable" hint={hint} hintAriaHidden={opts.hintAriaHidden} title={opts.title} testId={opts.testId} className={opts.className}>
        {cell}
      </ReadableInline>
    );
  }
  return (
    <ReadableBelow group="quantity-group" part="quantity-readable" hint={hint} hintAriaHidden={opts.hintAriaHidden} testId={opts.testId} className={opts.className}>
      {cell}
    </ReadableBelow>
  );
}

function renderScaled({ placement, readablePrimary, exactValue, exactFull, readableStr, props }: ScaledQuantityView) {
  if (!readablePrimary) {
    if (placement === "title") {
      return <QuantityCell valueText={exactValue} unit={props.unit} title={readableStr} testId={props.testId} className={props.className} />;
    }
    return wrapPlacement(placement, readableStr, <QuantityCell valueText={exactValue} unit={props.unit} />, {
      hintAriaHidden: true,
      testId: props.testId,
      className: props.className,
    });
  }
  const { valueText, unit } = splitReadableWeight(readableStr);
  if (placement === "title") {
    return <QuantityCell valueText={valueText} unit={unit} title={exactFull} srText={exactFull} testId={props.testId} className={props.className} />;
  }
  return wrapPlacement(placement, exactFull, <QuantityCell valueText={valueText} unit={unit} ariaHidden />, {
    title: placement === "inline" ? exactFull : undefined,
    testId: props.testId,
    className: props.className,
  });
}

function resolveReadableQuantity(n: number, props: QuantityProps): { placement: "below" | "title" | "inline"; readablePrimary: boolean; readableStr: string } | null {
  if (!props.weight) return null;
  const readablePrimary = props.primary === "readable";
  const placement = props.readable ?? (readablePrimary ? "title" : undefined);
  if (!placement) return null;
  const readableStr = formatReadableWeight(roundDecimal(n, clampDecimals(props.decimals ?? 3)), {
    from: props.weight,
    locale: props.locale,
    primary: readablePrimary,
    approx: !readablePrimary,
  });
  return readableStr === null ? null : { placement, readablePrimary, readableStr };
}

/**
 * 数量展示:等宽数字、不换行,单位是数字后的小字;0 是真实数量,照常显示。
 * 重量可加吨 / 万吨量级提示(`weight` + `readable`,与 `Money readable` 同一套放法);不改显示值、不进排序与导出。
 */
export function Quantity(props: QuantityProps) {
  const n = toFiniteNumber(props.value);
  if (n === null) {
    return (
      <span data-part="quantity-cell" data-fallback="" data-test-id={props.testId} className={joinClass("whitespace-nowrap tabular-nums text-ink-faint", props.className)}>
        {props.fallback ?? DEFAULT_FALLBACK}
      </span>
    );
  }
  const formatOpts = { ...(props.decimals === undefined ? {} : { decimals: props.decimals }), locale: props.locale };
  const exactValue = formatQuantity(props.value, formatOpts);
  const plain = <QuantityCell valueText={exactValue} unit={props.unit} testId={props.testId} className={props.className} />;
  const scaled = resolveReadableQuantity(n, props);
  if (!scaled) return plain;
  const exactFull = formatQuantity(props.value, { ...formatOpts, unit: props.unit ?? props.weight });
  // 账号关了「重量换算显示」时原样显示精确值;本组件不读上下文,由 WeightScaleGate 二选一。
  return (
    <WeightScaleGate off={plain} locale={props.locale}>
      {renderScaled({ ...scaled, exactValue, exactFull, props })}
    </WeightScaleGate>
  );
}
