"use client";

import { forwardRef } from "react";
import { Button, type ButtonProps } from "../primitives/button";
import { useGuard } from "./permission";
import type { AllowedAction, DeniedDisplay, PermissionRule } from "./permission-core";

export type GuardedButtonProps = ButtonProps & {
  /** 客户端权限码规则(经 PermissionProvider 判断)。 */
  permission?: PermissionRule;
  /** 服务端 allowed_actions 项; `null` = key 缺失 → 隐藏。数据加载后缺少该操作要传 null(用 allowedActionOf)。 */
  action?: AllowedAction | null;
  /** 无权限时覆盖展示方式。 */
  denied?: DeniedDisplay;
};

/** 纯文本态保留的属性: id、aria-*、data-*(data-part 由组件自己定);`testId` 同样落到 data-test-id。 */
function textPassthrough(props: Record<string, unknown>): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (key === "id" || key.startsWith("aria-") || (key.startsWith("data-") && key !== "data-part")) kept[key] = value;
  }
  return kept;
}

/**
 * 按权限渲染 Button:
 * 有权限 → 原样; 无权限有原因 → `blockedReason`(可点、aria-disabled、toast 提示);
 * 无原因却要求置灰 → 原生 disabled; text → 纯文本; hidden → 不渲染。
 * ref 透传到 `<button>`, 可直接替换 Button(popover 锚点、对话框关闭后还焦点)。
 */
export const GuardedButton = forwardRef<HTMLButtonElement, GuardedButtonProps>(function GuardedButton(props, ref) {
  const { permission, action, denied, ...rest } = props;
  const decision = useGuard({ rule: permission, action, denied });
  const buttonProps = rest as ButtonProps;

  switch (decision.state) {
    case "enabled":
      return <Button ref={ref} {...buttonProps} />;
    case "disabled":
      return decision.reason ? (
        <Button ref={ref} {...buttonProps} blockedReason={decision.reason} />
      ) : (
        <Button ref={ref} {...buttonProps} disabled />
      );
    case "text":
      return (
        <span
          {...textPassthrough(rest as Record<string, unknown>)}
          {...(buttonProps.testId === undefined ? {} : { "data-test-id": buttonProps.testId })}
          data-part="guarded-text"
          className={`text-ink-faint ${buttonProps.className ?? ""}`.trim()}
          title={decision.reason ?? undefined}
        >
          {buttonProps.children}
        </span>
      );
    default:
      return null;
  }
});
