"use client";

import { EnterpriseLocalAccountsSurface, type EnterpriseLocalAccountsPermissions } from "@easy-enterprise/ui/enterprise-local-accounts";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { BASELINE_PERMISSIONS, createLocalAccountsAdapter, CURRENT_ACCOUNT_ID, LOCAL_ACCOUNTS_LABELS } from "./local-accounts-fixtures";

/*
 * 本地账户(antd 实现):列表、搜索、创建 / 编辑抽屉、权限选择、一次性密码交接。
 * 当前登录账号为 admin(本地超管);增删改都落在内存假后端里。
 */

const MANAGE: EnterpriseLocalAccountsPermissions = { view: true, manage: true };
const VIEW_ONLY: EnterpriseLocalAccountsPermissions = { view: true, manage: false };
const DENIED: EnterpriseLocalAccountsPermissions = { view: false, manage: false };

const SUPERADMIN = { isLocalSuperadmin: true, accountId: CURRENT_ACCOUNT_ID };
const OPERATOR = { isLocalSuperadmin: false, accountId: "la-ops" };

export default function LocalAccountsPage() {
  const [manager] = useState(() => createLocalAccountsAdapter());
  const [viewer] = useState(() => createLocalAccountsAdapter());
  const [empty] = useState(() => createLocalAccountsAdapter({ empty: true }));
  const [failing] = useState(() => createLocalAccountsAdapter({ failLoad: true }));
  return (
    <div data-gallery-page="local-accounts" className="flex flex-col gap-8">
      <Demo title="本地账户" description="超级管理员可创建、编辑、授权与停用;基线自助权限锁定显示,不随授权提交。">
        <EnterpriseLocalAccountsSurface
          adapter={manager}
          labels={LOCAL_ACCOUNTS_LABELS}
          permissions={MANAGE}
          capabilities={SUPERADMIN}
          locale="zh-CN"
          baselinePermissions={BASELINE_PERMISSIONS}
        />
      </Demo>
      <Demo title="状态" description="只读成员、空列表、加载失败与无权限。">
        <StateGrid columns={2}>
          <Variant label="只读成员">
            <EnterpriseLocalAccountsSurface adapter={viewer} labels={LOCAL_ACCOUNTS_LABELS} permissions={VIEW_ONLY} capabilities={OPERATOR} locale="zh-CN" />
          </Variant>
          <Variant label="空列表">
            <EnterpriseLocalAccountsSurface adapter={empty} labels={LOCAL_ACCOUNTS_LABELS} permissions={MANAGE} capabilities={SUPERADMIN} locale="zh-CN" />
          </Variant>
          <Variant label="加载失败">
            <EnterpriseLocalAccountsSurface adapter={failing} labels={LOCAL_ACCOUNTS_LABELS} permissions={MANAGE} capabilities={SUPERADMIN} locale="zh-CN" />
          </Variant>
          <Variant label="无权限">
            <EnterpriseLocalAccountsSurface adapter={viewer} labels={LOCAL_ACCOUNTS_LABELS} permissions={DENIED} capabilities={OPERATOR} locale="zh-CN" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
