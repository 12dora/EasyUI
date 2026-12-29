"use client";

import type { KeyboardEvent, ReactNode } from "react";
import type { EnterpriseLinkRenderer } from "../enterprise/models";
import { pickLinkBehavior, RouterLink, type RouterLinkBehavior } from "../router/router";
import { toast } from "../toast";
import { useGuard } from "./permission";
import type { AllowedAction, DeniedDisplay, PermissionRule } from "./permission-core";

/** 可带链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`),有权限时原样转交链接。 */
export interface GuardedLinkProps extends RouterLinkBehavior {
  /** 已本地化的目标地址(EasyUI 不拼 locale 前缀)。 */
  href: string;
  children: ReactNode;
  className?: string;
  testId?: string;
  /** 客户端权限码规则(经 PermissionProvider 判断)。 */
  permission?: PermissionRule;
  /** 服务端 allowed_actions 项; `null` = key 缺失 → 隐藏。数据加载后缺少该操作要传 null(用 allowedActionOf)。 */
  action?: AllowedAction | null;
  /** 无权限时覆盖展示方式。 */
  denied?: DeniedDisplay;
  /** 单个链接的渲染覆盖(优先于 `EasyRouterProvider`); 默认 `RouterLink`(Provider 的 Link, 没挂时原生 `<a>`)。 */
  renderLink?: EnterpriseLinkRenderer;
  /** 点击被阻断链接时的 toast 级别, 默认 warning(同 Button.blockedToastVariant)。 */
  deniedToastVariant?: "warning" | "error";
}

function announce(reason: string | null, variant: "warning" | "error") {
  if (!reason) return;
  (variant === "error" ? toast.error : toast.warning)(reason);
}

interface BlockedLinkProps {
  reason: string | null;
  className: string;
  testId?: string;
  variant: "warning" | "error";
  children: ReactNode;
}

/** 置灰链接: 仍可聚焦/点击, 只用 toast 说明为什么去不了(语义同 Button.blockedReason)。 */
function BlockedLink({ reason, className, testId, variant, children }: BlockedLinkProps) {
  function onKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    announce(reason, variant);
  }
  return (
    <span
      role="link"
      aria-disabled="true"
      // 没有原因可解释时不进 Tab 序列, 免得键盘用户停在一个说不出原因的"不可用链接"上。
      tabIndex={reason ? 0 : -1}
      data-part="guarded-link"
      data-test-id={testId}
      title={reason ?? undefined}
      className={`cursor-not-allowed text-ink-faint ${className}`.trim()}
      onClick={() => announce(reason, variant)}
      onKeyDown={onKeyDown}
    >
      {children}
    </span>
  );
}

export function GuardedLink({
  href,
  children,
  className = "",
  testId,
  permission,
  action,
  denied,
  renderLink,
  deniedToastVariant = "warning",
  ...linkBehavior
}: GuardedLinkProps) {
  const decision = useGuard({ rule: permission, action, denied });
  switch (decision.state) {
    case "enabled":
      return renderLink ? (
        <>{renderLink({ ...pickLinkBehavior(linkBehavior), href, className, testId, children })}</>
      ) : (
        <RouterLink {...pickLinkBehavior(linkBehavior)} href={href} className={className} testId={testId}>
          {children}
        </RouterLink>
      );
    case "disabled":
      return (
        <BlockedLink reason={decision.reason} className={className} testId={testId} variant={deniedToastVariant}>
          {children}
        </BlockedLink>
      );
    case "text":
      return (
        <span data-part="guarded-text" data-test-id={testId} title={decision.reason ?? undefined} className={`text-ink-faint ${className}`.trim()}>
          {children}
        </span>
      );
    default:
      return null;
  }
}
