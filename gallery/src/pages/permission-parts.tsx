"use client";

import { GuardedButton, GuardedLink, useGuard, type AllowedAction, type DeniedDisplay, type PermissionRule } from "@easy-enterprise/ui/permission";
import type { ReactNode } from "react";

import { StateGrid, Variant } from "../demo";

export interface GuardCase {
  label: string;
  permission?: PermissionRule;
  action?: AllowedAction | null;
  denied?: DeniedDisplay;
}

const ARCHIVED = "该客户已归档,不能编辑";

export const GUARD_CASES: readonly GuardCase[] = [
  { label: "服务端允许", action: { allowed: true } },
  { label: "服务端拒绝(置灰,点击提示原因)", action: { allowed: false, reason: ARCHIVED } },
  { label: "服务端拒绝未给原因(默认原因)", action: { allowed: false } },
  { label: "allowed_actions 缺 key(隐藏)", action: null },
  { label: "denied=text", action: { allowed: false, reason: ARCHIVED }, denied: "text" },
  { label: "客户端 customer.edit", permission: "customer.edit" },
  { label: "anyOf [edit, delete]", permission: { anyOf: ["customer.edit", "customer.delete"] } },
  { label: "allOf [edit, delete]", permission: { allOf: ["customer.edit", "customer.delete"] } },
];

const STATE_CAPTION: Record<string, string> = {
  enabled: "可用",
  disabled: "置灰",
  text: "纯文本",
  hidden: "(已隐藏)",
};

/** 演示槽位:控件右侧注明当前状态,隐藏时槽位仍占一格,网格不塌。 */
function GuardSlot({ item, children }: { item: GuardCase; children: ReactNode }) {
  const decision = useGuard({ rule: item.permission, action: item.action, denied: item.denied });
  return (
    <Variant label={item.label}>
      <div className="flex min-h-8 flex-wrap items-center gap-3">
        {children}
        <span className="text-caption text-ink-faint" data-part="guard-state">
          {STATE_CAPTION[decision.state]}
        </span>
      </div>
    </Variant>
  );
}

export function GuardedButtonGrid() {
  return (
    <StateGrid columns={4}>
      {GUARD_CASES.map((item) => (
        <GuardSlot key={item.label} item={item}>
          <GuardedButton permission={item.permission} action={item.action} denied={item.denied}>
            编辑客户
          </GuardedButton>
        </GuardSlot>
      ))}
    </StateGrid>
  );
}

export function GuardedLinkGrid() {
  return (
    <StateGrid columns={4}>
      {GUARD_CASES.map((item) => (
        <GuardSlot key={item.label} item={item}>
          <GuardedLink
            href="#/permission?customer=1024"
            className="text-body text-[rgb(var(--amber))] underline-offset-2 hover:underline"
            permission={item.permission}
            action={item.action}
            denied={item.denied}
          >
            查看合同
          </GuardedLink>
        </GuardSlot>
      ))}
    </StateGrid>
  );
}
