"use client";

import { Badge, Button } from "@easy-enterprise/ui";
import {
  EnterpriseAccountSecuritySurface,
  EnterpriseSecurityMethodRow,
  type EnterpriseSecurityPermissions,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { createSecurityAdapter } from "./enterprise-adapters";
import { CATALOG } from "./enterprise-fixtures";

/*
 * 账号安全:修改密码、验证器(TOTP)与通行密钥。陈列站不唤起浏览器的通行密钥对话框,
 * 所以「添加」为不可用态;启用验证器时任意 6 位数字即可通过。修改密码时当前密码填 0000 模拟失败。
 */

const FULL: EnterpriseSecurityPermissions = {
  password: true,
  totpStatus: true,
  createTotp: true,
  disableTotp: true,
  viewPasskeys: true,
  canRegisterPasskeys: true,
  canDeletePasskeys: true,
};

const PASSWORD_ONLY: EnterpriseSecurityPermissions = {
  password: true,
  totpStatus: false,
  createTotp: false,
  disableTotp: false,
  viewPasskeys: false,
  canRegisterPasskeys: false,
  canDeletePasskeys: false,
};

const NONE: EnterpriseSecurityPermissions = { ...PASSWORD_ONLY, password: false };

function AccountSecurityDemo() {
  const [full] = useState(() => createSecurityAdapter());
  const [toastMode] = useState(() => createSecurityAdapter());
  const [failing] = useState(() => createSecurityAdapter({ failLoad: true }));
  return (
    <Demo title="账号安全" description="密码卡 + 二次验证卡(验证器在上、通行密钥在下);卡片按权限出现。">
      <div className="flex flex-col gap-8">
        <Variant label="完整权限">
          <EnterpriseAccountSecuritySurface adapter={full} labels={CATALOG.security} permissions={FULL} />
        </Variant>
        <StateGrid columns={2}>
          <Variant label="toast 反馈 · 无页头">
            <EnterpriseAccountSecuritySurface adapter={toastMode} labels={CATALOG.security} permissions={FULL} feedbackMode="toast" showHeader={false} />
          </Variant>
          <Variant label="二次验证加载失败">
            <EnterpriseAccountSecuritySurface adapter={failing} labels={CATALOG.security} permissions={FULL} />
          </Variant>
          <Variant label="仅密码">
            <EnterpriseAccountSecuritySurface adapter={full} labels={CATALOG.security} permissions={PASSWORD_ONLY} />
          </Variant>
          <Variant label="无权限 · toast 模式">
            <EnterpriseAccountSecuritySurface
              adapter={full}
              labels={CATALOG.security}
              permissions={NONE}
              feedbackMode="toast"
              permissionDeniedActions={<Button variant="secondary" size="sm">{CATALOG.security.permissionDeniedAction}</Button>}
            />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

function SecurityMethodRowDemo() {
  return (
    <Demo title="安全方式行" description="标题 + 说明 + 状态 + 操作的一行;可在下方展开内容。">
      <StateGrid columns={2}>
        <Variant label="已启用">
          <EnterpriseSecurityMethodRow
            title={CATALOG.security.authenticator}
            description={CATALOG.security.authenticatorHint}
            status={<Badge tone="success">{CATALOG.security.enabled}</Badge>}
            action={<Button variant="ghost" size="sm">{CATALOG.security.disable}</Button>}
          />
        </Variant>
        <Variant label="未启用 · 带展开内容">
          <EnterpriseSecurityMethodRow
            title={CATALOG.security.passkeysTitle}
            description={CATALOG.security.passkeysDescription}
            action={<Button variant="outline" size="sm">{CATALOG.security.addPasskey}</Button>}
          >
            <p className="text-caption text-ink-faint">{CATALOG.security.passkeysEmpty}</p>
          </EnterpriseSecurityMethodRow>
        </Variant>
        <Variant label="仅标题">
          <EnterpriseSecurityMethodRow title={CATALOG.security.page.passwordTitle} />
        </Variant>
        <Variant label="长说明">
          <EnterpriseSecurityMethodRow
            title={CATALOG.security.authenticator}
            description="为本地应急账号启用 TOTP 身份验证器。启用后每次使用本地账号登录都需要输入验证器中的 6 位验证码;工作账号登录不受影响。"
            status={<Badge tone="muted">未启用</Badge>}
            action={<Button variant="outline" size="sm">{CATALOG.security.enable}</Button>}
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function EnterpriseSecurityPage() {
  return (
    <div data-gallery-page="enterprise-security" className="flex flex-col gap-8">
      <AccountSecurityDemo />
      <SecurityMethodRowDemo />
    </div>
  );
}
