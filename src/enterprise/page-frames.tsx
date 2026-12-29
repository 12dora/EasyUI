"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CardBody } from "../primitives/card-body";
import { Card } from "../primitives/card-root";
import { PageHeader } from "../primitives/page-header";
import { InlineNotice } from "../primitives/inline-notice";
import { toast } from "../toast";
import { ENTERPRISE_SETTINGS_MEASURE_CLASS, EnterpriseSettingsMeasure } from "./settings-body";

export interface EnterprisePublicShellProps {
  topbar: ReactNode;
  children: ReactNode;
  footer: ReactNode;
  /**
   * The global footer switch (设置 → 外观), usually
   * `resolveEnterpriseShowFooter(settings)`. `false` renders no footer wrapper and
   * the content region grows into the freed height. Default `true`.
   */
  showFooter?: boolean;
  contentAs?: "main" | "div";
  testId?: string;
}

/**
 * Shared public-page hierarchy used by login, logged-out and OIDC callback routes.
 * CSS-only shell — no `motion/react` on the public critical path.
 * Reduced-motion for any nested animation is handled by the host / remaining local importers.
 *
 * Viewport-height frame (not `min-h-dvh`): the content region owns the scrollbar
 * so the footer stays pinned to the bottom of the viewport instead of sitting at
 * the bottom of a long document where it scrolls out of view.
 */
export function EnterprisePublicShell({
  topbar,
  children,
  footer,
  showFooter = true,
  contentAs = "main",
  testId,
}: EnterprisePublicShellProps) {
  const Content = contentAs;
  return (
    <div className="flex h-dvh flex-col overflow-hidden" data-enterprise-surface="public-shell" data-test-id={testId}>
      {topbar}
      {/* easy-workspace:公开页内容区同样是工作区容器,内容统一按 ws-* 排版。 */}
      <Content className="easy-workspace min-h-0 flex-1 overflow-y-auto">{children}</Content>
      {showFooter && footer ? <div className="shrink-0">{footer}</div> : null}
    </div>
  );
}

export function EnterprisePasswordRecoverySurface({
  title,
  forced,
  forcedNotice,
  backAction,
  children,
  feedbackMode = "inline",
  testId = "change-password",
}: {
  title: string;
  forced: boolean;
  forcedNotice: string;
  backAction?: ReactNode;
  children: ReactNode;
  /** Default `inline` renders inline warning DOM; hosts may pass `toast`. */
  feedbackMode?: "inline" | "toast";
  /** 根节点测试标识;强制改密提示条为 `${testId}-forced-notice`。缺省 `change-password`。 */
  testId?: string;
}) {
  const forcedToastPane = forced && feedbackMode === "toast";
  const forcedToastPaneWasActive = useRef(false);
  // Toast mode announces the false -> true route entry; copy identity changes do not replay it.
  useEffect(() => {
    if (forcedToastPane && !forcedToastPaneWasActive.current) {
      toast.warning(forcedNotice, { id: "forced-password-notice" });
    }
    forcedToastPaneWasActive.current = forcedToastPane;
  }, [forcedNotice, forcedToastPane]);

  if (forced && feedbackMode === "toast") {
    return (
      <div className="flex min-h-[80dvh] items-center justify-center px-4 py-16" data-enterprise-surface="forced-password-recovery" data-test-id={testId}>
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <h1 className="text-page-title font-semibold tracking-tight text-ink">{title}</h1>
          </div>
          <Card size="lg">
            <div>{children}</div>
          </Card>
        </div>
      </div>
    );
  }
  if (forced) {
    return (
      <div className="flex min-h-[80dvh] items-center justify-center px-4 py-16" data-enterprise-surface="forced-password-recovery" data-test-id={testId}>
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <h1 className="text-page-title font-semibold tracking-tight text-ink">{title}</h1>
          </div>
          {/* 提示条与卡片同一个栈间距(--ui-gap-lg),不自带下外边距。 */}
          <div className="ui-stack-lg">
            <InlineNotice tone="warning" message={forcedNotice} testId={`${testId}-forced-notice`} />
            <Card size="lg">
              <div>{children}</div>
            </Card>
          </div>
        </div>
      </div>
    );
  }
  return (
    // 页头与表单卡片都随容器铺满(0.70:卡片不再收在 28rem 窄栏里,字段宽度归卡片里的表单栅格)。
    <div data-enterprise-surface="password-settings" data-test-id={testId}>
      <PageHeader spaced title={title} actions={backAction} />
      <div className="w-full min-w-0" data-part="password-settings-card">
        <Card>
          <CardBody>
            <EnterpriseSettingsMeasure>{children}</EnterpriseSettingsMeasure>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export interface EnterpriseSettingsPageFrameProps {
  children: ReactNode;
  /** 缺省 `enterprise-settings-page`。 */
  testId?: string;
  /**
   * `full`(默认,0.70 起)= 占满工作区、左对齐:页头与其它页面同一左右边,卡片铺满;卡片里成行内容的可读宽度由
   * `EnterpriseSettingsMeasure`(48rem 靠左)负责。`readable` = 0.70 前的整页 64rem 居中;巡检 `page-width` 会报它,除非写 `narrowReason`。
   */
  width?: "full" | "readable";
  /** `width="readable"` 的理由(`data-width-reason`),有它时巡检 `page-width` 不报这一页。 */
  narrowReason?: string;
}

/**
 * Settings page wrapper — deliberately headless; fills the workspace by default (0.70).
 *
 * It used to paint a product-level "设置 / Settings" `PageHeader` above every
 * feature surface, which stacked two H1s and a divider on every settings route
 * ("设置" over "本地账户"). The page heading now belongs to the innermost
 * surface, which is the only one that knows the leaf label, so this frame
 * renders no heading at all and every settings surface owns exactly one
 * `PageHeader`.
 */
export function EnterpriseSettingsPageFrame({ children, testId = "enterprise-settings-page", width = "full", narrowReason }: EnterpriseSettingsPageFrameProps) {
  const readable = width === "readable";
  const reason = readable && narrowReason?.trim() ? narrowReason.trim() : undefined;
  return (
    <div
      className={readable ? `mx-auto ${ENTERPRISE_SETTINGS_MEASURE_CLASS}` : "w-full"}
      data-page-width={readable ? "narrow" : undefined}
      data-width-reason={reason}
      data-test-id={testId}
    >
      {children}
    </div>
  );
}
