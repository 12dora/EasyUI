"use client";

/**
 * 吸底动作条的唯一外观与机制:FormFooter(表单页脚)与 SaveBar(整页保存栏)共用。
 *
 * - 外观:白底(`bg-paper`,卡片里也不换灰底)+ 上发丝线 + iOS 底部安全区;页级吸底再加 `shadow-raised` 勾轮廓。不做半透明 / 模糊。
 * - 吸附:相对 AppShell 主滚动区底边,负值 bottom 抵消主区底内边距(`--app-shell-main-pb`),再叠 `offsetBottom`
 *   (下方仍占视口底的 chrome,如宿主 WebView 底栏);`mb-[var(--easy-form-footer-bottom,0px)]` 在文档流底部同步预留
 *   `offsetBottom` 抬升高度,滚到底时最后一个字段不会被抬高后的底栏遮住。
 * - 滚动内边距:吸底时把实测占用(高度 + offsetBottom,后者由 0 宽探针换算像素)写成最近滚动容器的
 *   `scroll-padding-bottom` 与 `--easy-sticky-footer-height`(卸载还原,不覆盖容器 `padding-bottom`),
 *   校验滚到字段时不会被底栏挡住(`useFooterScrollPadding`)。
 * - 窄工作区(< ws-sm)按钮保留文字所需宽度后分配余宽,宽时按内容宽。
 */
import { useState, type CSSProperties, type ReactNode } from "react";

import { useFooterScrollPadding } from "./form-footer-scroll-padding";

// 完整字面量,Tailwind 才扫描得到。安全区走 .easy-safe-bottom(最小 0.75rem);紧凑框架在带底栏的 main 内把它归零。
export const STICKY_BAR_SURFACE = "easy-safe-bottom [--easy-safe-bottom-min:0.75rem] z-10 border-t border-hairline bg-paper pt-3";
/** 页级吸底操作栏在两端留出内边距，卡片内由卡片提供。 */
export const STICKY_BAR_PAGE_SURFACE = "shadow-raised px-3";
export const STICKY_BAR_POSITION =
  "sticky bottom-[calc(-1*var(--app-shell-main-pb,0px)+var(--easy-form-footer-bottom,0px))] mb-[var(--easy-form-footer-bottom,0px)]";
export const STICKY_BAR_BUTTONS = "[&>*]:flex-1 ws-sm:[&>*]:flex-none";

/** 元素级:`offsetBottom` 写入的下方 chrome 偏移,只在动作条自身及子孙上解析。 */
const BOTTOM_VAR = "--easy-form-footer-bottom";
// 0 宽探针:高度 = offsetBottom,供滚动容器 scroll-padding 换算像素。
const PROBE = "pointer-events-none absolute left-0 top-0 w-0 h-[var(--easy-form-footer-bottom,0px)]";

export interface StickyBar {
  /** 动作条根节点的 ref 回调。 */
  ref: (node: HTMLDivElement | null) => void;
  /** 生效的 offsetBottom(`"0px"` / 未给时 undefined)。 */
  offset: string | undefined;
  /** 根节点 style(带 offsetBottom 变量)。 */
  style: CSSProperties | undefined;
  /** 放在根节点第一个子节点的探针;没有 offsetBottom 时为 null。 */
  probe: ReactNode;
}

/** 吸底动作条的 ref / style / 探针 + 滚动内边距接线。`sticky=false` 时不写滚动内边距。 */
export function useStickyBar(sticky: boolean, offsetBottom: string | undefined, style?: CSSProperties): StickyBar {
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const [probe, setProbe] = useState<HTMLSpanElement | null>(null);
  const offset = offsetBottom && offsetBottom !== "0px" ? offsetBottom : undefined;
  useFooterScrollPadding(bar, probe, sticky);
  return {
    ref: setBar,
    offset,
    style: offset ? ({ ...style, [BOTTOM_VAR]: offset } as CSSProperties) : style,
    probe: offset ? <span ref={setProbe} aria-hidden="true" className={PROBE} /> : null,
  };
}
