"use client";

import { EnterpriseAuthorizationWorkspaceSkeleton, type EnterpriseDescriptorKey } from "@easy-enterprise/ui/enterprise";
import { EnterpriseAuthorizationWorkspace, EnterpriseDescriptorKeysTable } from "@easy-enterprise/ui/enterprise/authorization";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { createAuthorizationAdapter } from "./enterprise-adapters";
import { CATALOG, minutesFromNow } from "./enterprise-fixtures";

/*
 * 授权工作台:工作账号身份、权限服务状态、权限目录、用户授权、应用声明与应用信息密钥。
 * 全部数据来自内存假后端;刷新用户授权、测试连接、创建 / 停用 / 删除密钥都可操作。
 */

const LABELS = CATALOG.access.authorization;

function WorkspaceDemo() {
  const [manager] = useState(() => createAuthorizationAdapter());
  const [viewer] = useState(() => createAuthorizationAdapter());
  const [failing] = useState(() => createAuthorizationAdapter({ failLoad: true }));
  return (
    <Demo title="授权工作台" description="管理员看到完整目录、用户授权与密钥;非管理员只看业务状态。">
      <div className="flex flex-col gap-8">
        <Variant label="管理员 · 全部">
          <EnterpriseAuthorizationWorkspace adapter={manager} labels={LABELS} locale="zh-CN" timeZone="Asia/Shanghai" />
        </Variant>
        <StateGrid columns={2}>
          <Variant label="非管理员 · 仅权限服务">
            <EnterpriseAuthorizationWorkspace adapter={viewer} labels={LABELS} locale="zh-CN" canManage={false} section="authorization" />
          </Variant>
          <Variant label="仅工作账号身份">
            <EnterpriseAuthorizationWorkspace adapter={viewer} labels={LABELS} locale="zh-CN" section="identity" />
          </Variant>
          <Variant label="加载失败 · 内联">
            <EnterpriseAuthorizationWorkspace adapter={failing} labels={LABELS} locale="zh-CN" />
          </Variant>
          <Variant label="加载失败 · toast 模式">
            <EnterpriseAuthorizationWorkspace adapter={failing} labels={LABELS} locale="zh-CN" feedbackMode="toast" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

const KEYS: readonly EnterpriseDescriptorKey[] = [
  { id: "k1", name: "运维巡检", tokenPrefix: "eak_3f9a", active: true, lastUsedAt: minutesFromNow(-30), createdAt: minutesFromNow(-60 * 24 * 40) },
  { id: "k2", name: "旧版同步脚本", tokenPrefix: "eak_81c2", active: false, lastUsedAt: null, createdAt: minutesFromNow(-60 * 24 * 200) },
  { id: "k3", name: "华东区域数据仓库夜间批量抽取任务(只读)", tokenPrefix: "eak_c07d", active: true, lastUsedAt: minutesFromNow(-60 * 9), createdAt: minutesFromNow(-60 * 24 * 7) },
];

function DescriptorKeysDemo() {
  const [items, setItems] = useState<readonly EnterpriseDescriptorKey[]>(KEYS);
  return (
    <Demo title="应用信息密钥表" description="停用 / 删除就地生效;窄屏横向滚动,不撑破页面。">
      <StateGrid columns={2}>
        <Variant label="有数据">
          <EnterpriseDescriptorKeysTable
            items={items}
            labels={LABELS}
            onToggle={(item) => setItems((current) => current.map((key) => (key.id === item.id ? { ...key, active: !key.active } : key)))}
            onDelete={(item) => setItems((current) => current.filter((key) => key.id !== item.id))}
          />
        </Variant>
        <Variant label="空">
          <EnterpriseDescriptorKeysTable items={[]} labels={LABELS} onToggle={() => undefined} onDelete={() => undefined} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function EnterpriseAuthzPage() {
  return (
    <div data-gallery-page="enterprise-authz" className="flex flex-col gap-8">
      <WorkspaceDemo />
      <Demo title="工作台骨架" description="首帧占位,高度与工作台首屏一致。">
        <EnterpriseAuthorizationWorkspaceSkeleton />
      </Demo>
      <DescriptorKeysDemo />
    </div>
  );
}
