"use client";

import type { ReactNode } from "react";

import { CardBodyFrame } from "./card-body-frame";
import { useCardActionLayer } from "./card-click";

export interface CardBodyProps {
  /** 正文贴边(表格 / 列表出血到卡片边)。缺省 false:在 `<Card flush>` 内自动补回与 `CardHeader` 相同的水平内边距;传 true 在普通或贴边 `<Card>` 内均贴到卡片左右边缘。 */
  flush?: boolean;
  /** 内容超出时在正文内滚动(配合封顶高度的 Card / SplitPane)。可点卡片里滚动正文在拉伸层之上(可滚动,点它不打开卡片)。 */
  scroll?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

export function CardBody({ flush = false, scroll = false, className = "", testId, children }: CardBodyProps) {
  const layer = useCardActionLayer();
  // 等高网格会给 Card 确定高度。普通正文按内容高度分配空间，避免长短不一的兄弟正文被等分后裁掉。
  const bodyClass = `min-h-0 ${scroll ? `flex-1 overflow-y-auto ${layer}` : "flex-auto"} ${className}`.replace(/\s+/g, " ").trim();
  return (
    <CardBodyFrame part="card-body" flush={flush} className={bodyClass} dataScroll={scroll} testId={testId}>
      {children}
    </CardBodyFrame>
  );
}
