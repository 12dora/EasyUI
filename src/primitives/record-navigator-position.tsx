/**
 * RecordNavigatorPosition(逐条导航条的结构化位置):把「第 1 页第 4 个」这类位置拆成段,统一呈现 ——
 * 数字突出(墨色、等宽数字、中粗),前后的词(「第」「页」「条」/ `Page`)弱化为说明字,段与段之间一个小间隔点(中点 ·)。
 * 作为 `RecordNavigator` 的 `position` 传入;段的文案由宿主按语言给(词序因语言而异,本组件不拼句子)。
 * 导航条另渲染一份把各段值换成 `reserve` 的不可见占位,与实际内容叠在同一格,位置的宽度取两者大者。
 */
import { Fragment, type ReactNode } from "react";

export interface RecordNavigatorPositionSegment {
  /** 数字(或其它要突出的值),如页码、页内序号。 */
  value: ReactNode;
  /** 数字之前的词,如「第」「Page」(没有词时不给)。 */
  prefix?: ReactNode;
  /** 数字之后的词,如「页」「个」。 */
  suffix?: ReactNode;
  /**
   * 这一段在整个队列里最宽时的值(如总页数、每页条数),`RecordNavigator` 按它给位置留宽,翻页时宽度不变;
   * 缺省按当前值的位数、至少 2 位留宽。
   */
  reserve?: ReactNode;
}

export interface RecordNavigatorPositionProps {
  /** 从左到右的段;段间自动画间隔点。 */
  segments: readonly RecordNavigatorPositionSegment[];
}

const WORD_CLASS = "text-ink-soft";
const VALUE_CLASS = "font-medium text-ink tabular-nums";

export function RecordNavigatorPosition({ segments }: RecordNavigatorPositionProps) {
  return (
    <span className="inline-flex items-baseline gap-2 whitespace-nowrap" data-part="record-navigator-segments">
      {segments.map((segment, index) => (
        <Fragment key={index}>
          {index > 0 ? <span aria-hidden="true" className="shrink-0 text-ink-faint" data-part="record-navigator-divider">
              ·
            </span> : null}
          <span className="inline-flex items-baseline gap-1" data-part="record-navigator-segment">
            {segment.prefix ? <span className={WORD_CLASS}>{segment.prefix}</span> : null}
            <span className={VALUE_CLASS}>{segment.value}</span>
            {segment.suffix ? <span className={WORD_CLASS}>{segment.suffix}</span> : null}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
