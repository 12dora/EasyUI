import { SYSTEM_CLOCK, type AppClock } from "../clock-core";
import { defaultLabelsOf, mergeLabels, resolveUiLocale } from "../label-locale";
import { formatDataAsOf, type DataAsOfLabels, type FormatDataAsOfOptions } from "./data-as-of-format";
import { DATA_AS_OF_LABEL_CATALOG } from "./data-as-of-labels";

export { formatDataAsOf, parseDataTime, safeLocale, safeTimeZone, type DataAsOfLabels, type DataAsOfText, type FormatDataAsOfOptions } from "./data-as-of-format";

export interface DataAsOfProps extends Omit<FormatDataAsOfOptions, "labels" | "at"> {
  /** 数据时间;未到(加载中)或无法解析时渲染占位,页头高度不变。 */
  at?: FormatDataAsOfOptions["at"] | null;
  /**
   * 缺省取 `DATA_AS_OF_LABEL_CATALOG`(按 `locale`,不给为中文),逐键覆盖。
   * 本组件不用 hook(服务端可渲染),不读 `UiLocaleProvider`;要跟随应用语言请传 `locale`。
   */
  labels?: Partial<DataAsOfLabels>;
  /** now / timeZone 的默认来源,缺省 SYSTEM_CLOCK;显式传入的 now / timeZone 优先。 */
  clock?: AppClock;
  className?: string;
  testId?: string;
}

const CAPTION_CLASS = "font-sans normal-case tracking-normal text-caption text-ink-faint tabular-nums";

/**
 * 页头 meta 里的数据时间戳;显式正文字体,放进大写 / 等宽槽位也不走样。
 * 没有可显示的时间(`at` 未到或无法解析)时渲染同一个 span 的隐形占位:同样的字号行高、`aria-hidden`、
 * 不播报文字,带 `data-pending`,保住页头 meta 那一行 —— 数据到达后文字原地换入,页签与正文不会被往下推。
 * 因此要显示数据时间的页面应无条件写 `<DataAsOf at={maybe} />`,不要再用 `maybe ? <DataAsOf /> : null` 去掉这一行。
 * 不用 hook,服务端组件可直接渲染;客户端处于 AppClockProvider 下时传 `clock={useAppClock()}`。
 */
export function DataAsOf({ at, className = "", testId, clock = SYSTEM_CLOCK, labels: labelsProp, ...options }: DataAsOfProps) {
  const labels = mergeLabels(defaultLabelsOf(DATA_AS_OF_LABEL_CATALOG, resolveUiLocale(options.locale)), labelsProp);
  // now / timeZone 没传时跟随时钟(演示固定日期、非默认时区);显式传入优先。
  const value = at == null ? null : formatDataAsOf({ ...options, at, labels, now: options.now ?? clock.now(), timeZone: options.timeZone ?? clock.timeZone });
  if (!value) {
    // 不带 testId / title:占位不是数据时间,测试按 data-pending 区分。
    return (
      <span className={`invisible ${CAPTION_CLASS} ${className}`.trim()} aria-hidden="true" data-part="data-as-of" data-pending="">
        {"\u00a0"}
      </span>
    );
  }
  return (
    <span
      className={`${CAPTION_CLASS} ${className}`.trim()}
      title={value.title}
      // now 默认取渲染时刻,跨天时服务端与浏览器文案可能不同;以客户端为准。
      suppressHydrationWarning
      data-part="data-as-of"
      data-test-id={testId}
    >
      {value.text}
    </span>
  );
}
