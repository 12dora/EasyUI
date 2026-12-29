"use client";

import type { CSSProperties, ReactNode } from "react";

import { ActionRow } from "./action-row";
import { useCardLayout, type CardLayout, type CardSize } from "./card-context";
import { STICKY_BAR_BUTTONS, STICKY_BAR_PAGE_SURFACE, STICKY_BAR_POSITION, STICKY_BAR_SURFACE, useStickyBar } from "./sticky-action-bar";

/**
 * 表单底部动作条(保存 / 取消)。
 *
 * 外观与吸底机制与 SaveBar 同一套(`sticky-action-bar.tsx`):白底 + 上发丝线,页级吸底加轮廓阴影。
 * - `page`:吸附在 AppShell 主滚动区底部。主区有底内边距(`--app-shell-main-pb`),
 *   用负值 bottom 抵消,动作条才真正贴住可视区底边。
 * - `card`:放在 Card 内(默认 overflow-clip 不形成滚动容器,sticky 照常生效),左右以负外边距贴到
 *   卡片边缘,同样吸附主滚动区底部。不在 Card 内时不做贴边,避免溢出父级。
 * 两种都留出 iOS 底部安全区。`offsetBottom` 把吸底条再抬离下方仍占用视口底的 chrome,并以同值 `margin-bottom`
 * 在文档流末尾留出抬升空间。吸底时把实测占用(高度 + offsetBottom)写成最近滚动容器的 `scroll-padding-bottom`
 * 与 `--easy-sticky-footer-height`(卸载还原,不改写容器 `padding-bottom`),校验滚到字段或滚到底部时最后一个字段
 * 都不会被底栏挡住。吸底时根节点带 `data-easy-float-avoid`:悬浮的 RecordNavigator 按几何让开它(含滚到底脱离吸附时)。窄工作区(< ws-sm)按钮保留文字所需宽度后分配余宽,宽时右对齐。
 */
export type FormFooterPlacement = "page" | "card";
export type FormFooterAlign = "end" | "between";

export interface FormFooterProps {
  children: ReactNode;
  /** 默认 true;false 时作为普通静态行渲染。 */
  sticky?: boolean;
  placement?: FormFooterPlacement;
  align?: FormFooterAlign;
  /**
   * CSS 长度,叠在 `--app-shell-main-pb` 补偿之上,把吸底条抬离下方 chrome(如宿主 WebView 底栏)。
   * 可写变量,如 `"var(--easy-chrome-bottom)"`。缺省 `"0px"`。只描述下方 chrome,不是 footer 自身高度。
   */
  offsetBottom?: string;
  testId?: string;
  /** 追加到根节点(吸附 / 贴边类之后)。 */
  className?: string;
  style?: CSSProperties;
}

// 完整字面量,保证 Tailwind 扫描得到。
const CARD_BLEED: Record<CardSize, { card: string; plain: string }> = {
  // sm / md 与 card.tsx 的卡片内边距同值,随「行距」:sm = `--ui-card-pad` 封顶 12px,md = `--ui-card-pad`;lg 是固定档。
  sm: {
    card: "-mx-[min(var(--ui-card-pad,12px),12px)] px-[min(var(--ui-card-pad,12px),12px)]",
    plain: "ws-md:-mx-[min(var(--ui-card-pad,12px),12px)] ws-md:px-[min(var(--ui-card-pad,12px),12px)]",
  },
  md: {
    card: "-mx-[var(--ui-card-pad,16px)] px-[var(--ui-card-pad,16px)]",
    plain: "ws-md:-mx-[var(--ui-card-pad,16px)] ws-md:px-[var(--ui-card-pad,16px)]",
  },
  lg: { card: "-mx-5 px-5", plain: "ws-md:-mx-5 ws-md:px-5" },
};


function cardBleedClass(layout: CardLayout): string {
  if (!layout.inCard) return "";
  // flush 卡片正文本身无水平内边距,无需负外边距,只补自己的内边距。
  if (layout.flush) return layout.paddingX;
  return CARD_BLEED[layout.size][layout.phoneSurface];
}

function footerClasses(sticky: boolean, bleed: string, className: string | undefined, placement: FormFooterPlacement): string {
  const page = sticky && placement === "page" ? STICKY_BAR_PAGE_SURFACE : "";
  return [STICKY_BAR_SURFACE, sticky ? STICKY_BAR_POSITION : "", page, bleed, className].filter(Boolean).join(" ");
}

export function FormFooter({ children, sticky = true, placement = "page", align = "end", offsetBottom, testId, className, style }: FormFooterProps) {
  const layout = useCardLayout();
  const bar = useStickyBar(sticky, offsetBottom, style);
  const bleed = placement === "card" ? cardBleedClass(layout) : "";
  const rowAlign = align === "between" ? "between" : "right";
  // 吸底时根节点是悬浮条(RecordNavigator)要让开的障碍物(`data-easy-float-avoid`,见 FLOAT_AVOID_ATTRIBUTE);
  // 静态行不算,悬浮条不会随它滚过视口底而上下跳。
  return (
    <div
      className={footerClasses(sticky, bleed, className, placement)}
      ref={bar.ref}
      style={bar.style}
      data-part="form-footer"
      data-placement={placement}
      data-sticky={sticky || undefined}
      data-easy-float-avoid={sticky || undefined}
      data-align={align}
      data-offset-bottom={bar.offset}
      data-test-id={testId}
    >
      {bar.probe}
      <ActionRow align={rowAlign} className={STICKY_BAR_BUTTONS}>
        {children}
      </ActionRow>
    </div>
  );
}
