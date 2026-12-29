"use client";

import type { ReactNode } from "react";

import { Icon } from "../icons/icon";
import { overlayBodyPad, overlayBodyStyle, overlayInlinePad, useSimulatedPhone } from "./simulated-viewport";
import { CompactLayoutProvider, useOverlayBody } from "./use-compact-layout";

/**
 * 面板宽度档位:sm / md 与 Dialog 同宽(28 / 36rem),lg / xl 覆盖详情抽屉常用的 42 / 46rem,
 * 2xl(60rem)给带明细表的单据新建 / 登记表单。
 * 按表单列数选(栅格量面板减内边距后的宽度,列最小 12rem,两档行距一样):
 * sm 28rem = 1 列(字段都整行);md 36rem = 2 列;lg 42rem ≈ 3 列(正文出现常规滚动条时 2 列);xl 46rem = 3 列;2xl 60rem = 4 列(带明细表的单据)。
 * ≤ 2 个字段的短动作不用抽屉,用 `FormDialog`。
 */
export type SlideOverSize = "sm" | "md" | "lg" | "xl" | "2xl";

// 完整字面量,保证 Tailwind 扫描得到;手机上不超过视口。
export const SLIDE_OVER_SIZES: Record<SlideOverSize, string> = {
  sm: "w-[min(28rem,100vw)]",
  md: "w-[min(36rem,100vw)]",
  lg: "w-[min(42rem,100vw)]",
  xl: "w-[min(46rem,100vw)]",
  "2xl": "w-[min(60rem,100vw)]",
};

/** 未给 size / widthClass 时的历史宽度(24rem),保持旧调用方外观不变。 */
export const SLIDE_OVER_DEFAULT_WIDTH = "w-[min(24rem,100vw)]";

function suffix(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

export interface SlideOverHeaderProps {
  title?: ReactNode;
  eyebrow?: ReactNode;
  /** 标题下方的一段说明(muted);根节点经 aria-describedby 指向它。 */
  description?: ReactNode;
  actions?: ReactNode;
  titleId: string;
  descriptionId: string;
  closeLabel: string;
  /** undefined = 关闭入口禁用(提交中或退场中)。 */
  onClose: (() => void) | undefined;
  testId?: string;
}

/** 标题栏:结构与 Dialog 标题栏一致(眉题 + 标题,右侧动作 + 关闭)。 */
export function SlideOverHeader({ title, eyebrow, description, actions, titleId, descriptionId, closeLabel, onClose, testId }: SlideOverHeaderProps) {
  const disabled = onClose === undefined;
  const simulatedPhone = useSimulatedPhone();
  const pad = simulatedPhone ? `${overlayInlinePad(true)} pb-4 pt-4` : `${overlayInlinePad(false)} pb-4 pt-5 max-md:pt-4`;
  return (
    <div data-part="slide-over-header" className={`flex shrink-0 items-start justify-between gap-4 border-b border-ink/12 ${pad}`}>
      <div className="min-w-0 flex-1">
        {eyebrow ? <div className="eyebrow mb-1.5">{eyebrow}</div> : null}
        {title ? (
          <h2 id={titleId} className="font-semibold text-section-title text-ink" data-test-id={suffix(testId, "title")}>
            {title}
          </h2>
        ) : null}
        {description ? (
          <div id={descriptionId} data-part="slide-over-description" className="mt-1 text-body text-ink-soft" data-test-id={suffix(testId, "description")}>
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div data-part="slide-over-actions" className="flex shrink-0 items-center gap-2">
          {actions}
        </div>
      ) : null}
      <button
        type="button"
        onClick={onClose}
        disabled={disabled}
        aria-disabled={disabled || undefined}
        aria-label={closeLabel}
        data-part="slide-over-close"
        data-test-id={suffix(testId, "close")}
        className="easy-hit -mr-1 inline-flex items-center justify-center text-ink-soft hover:text-ink disabled:cursor-default disabled:opacity-40"
      >
        <Icon glyph="x" size={16} />
      </button>
    </div>
  );
}

/**
 * 正文:唯一的滚动区,标题栏与页脚固定不动;滚动节点不带内边距(紧凑版式按它的边框盒 = 面板宽度测量),
 * 内边距与工作区容器(`easy-workspace`,容器查询量内容宽 = 面板减内边距)在内层包裹上,这样 `sticky top-0` 的子节点静止时与同行兄弟对齐、滚动后贴滚动区顶边。
 */
export function SlideOverBody({ children }: { children?: ReactNode }) {
  const body = useOverlayBody();
  const pad = overlayBodyPad(useSimulatedPhone());
  return (
    <div
      ref={body.ref}
      data-part="slide-over-body"
      // 与 AppShell / CompactAppFrame / Dialog 相同:内容展开导致滚动条出现 / 消失时内容不横向抖动;非覆盖式滚动条下扣减行末内边距以对齐页脚。
      style={overlayBodyStyle(body.gutter)}
      className="min-h-0 flex-1 overflow-y-auto"
    >
      <div data-part="slide-over-body-inner" className={`easy-workspace ui-stack ${pad}`}>
        <CompactLayoutProvider compact={body.compact}>{children}</CompactLayoutProvider>
      </div>
    </div>
  );
}

/** 页脚:与 Dialog / FormFooter 同一外观,留出 iOS 底部安全区;`start` 靠左(同 FormSlideOver `footerStart`),动作靠右。 */
export function SlideOverFooter({ children, start, testId }: { children?: ReactNode; start?: ReactNode; testId?: string }) {
  // 上下留白与正文同一变量(`--ui-dialog-py`,随「行距」);手机收到 16px;底部不小于 iOS 安全区。
  const pad = useSimulatedPhone()
    ? `${overlayInlinePad(true)} pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]`
    : `${overlayInlinePad(false)} pt-[var(--ui-dialog-py,20px)] pb-[max(var(--ui-dialog-py,20px),env(safe-area-inset-bottom))] max-md:pt-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))]`;
  return (
    <div
      data-part="slide-over-footer"
      data-test-id={suffix(testId, "footer")}
      className={`easy-workspace flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/12 bg-paper-deep/30 ${pad}`}
    >
      {start ? (
        <div data-part="slide-over-footer-start" className="mr-auto min-w-0">
          {start}
        </div>
      ) : null}
      {children}
    </div>
  );
}
