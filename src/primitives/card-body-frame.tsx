"use client";

import type { ReactNode } from "react";

import { CardBleed } from "./card-bleed";
import { CardInsetScope, useCardInset } from "./card-context";

export interface CardBodyFrameProps {
  /** 根节点 `data-part`,缺省 `card-body`(Section 传 `section-body`)。 */
  part?: string;
  /**
   * 正文贴边(表格 / 列表出血到卡片边)。
   * - 缺省 false:在 `<Card flush>` 内自动补回与 `CardHeader` 相同的水平内边距;
   * - true:在 `<Card flush>` 内退出内边距直达卡片边,在普通 `<Card>` 内经 `CardBleed` 负外边距出血到卡片边。
   */
  flush?: boolean;
  className?: string;
  dataScroll?: boolean;
  testId?: string;
  children: ReactNode;
}

/**
 * 卡片(`CardBody`)与分区(`Section`)共用的正文容器(全库唯一实现,内部辅助组件):
 * - `flush={false}`(默认):在 `<Card flush>` 内补回与 `CardHeader` 相同的水平内边距(`useCardInset("x")`),
 *   并用 `CardInsetScope` 把子孙复位为不贴边(防双重缩进);
 * - `flush={true}`:走 `CardBleed` —— 在 `<Card flush>` 内不补内边距,在普通 `<Card>` 内用负外边距抵消卡片水平内边距,
 *   让表格 / 分隔线列表无论外层 Card 是否写了 `flush` 都直达卡片左右边缘。
 */
export function CardBodyFrame({ part = "card-body", flush = false, className = "", dataScroll, testId, children }: CardBodyFrameProps) {
  const inset = useCardInset(flush ? false : "x");
  if (flush) {
    return (
      <CardBleed part={part} className={className} dataFlush dataScroll={dataScroll} testId={testId}>
        {children}
      </CardBleed>
    );
  }
  const mergedClass = `${inset} ${className}`.replace(/\s+/g, " ").trim();
  return (
    <div className={mergedClass || undefined} data-part={part} data-scroll={dataScroll || undefined} data-test-id={testId}>
      <CardInsetScope active={Boolean(inset)}>{children}</CardInsetScope>
    </div>
  );
}
