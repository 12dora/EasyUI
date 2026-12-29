"use client";

/**
 * 设置 → 登录与权限 → 业务权限:描述符密钥卡片与应用声明导出。
 *
 * 从 authorization-workspace.tsx 拆出来,让工作区组件留在文件 / 函数体量门槛之内。
 * 类型只以 `import type` 从那边取回,没有运行时循环引用;`EnterpriseDescriptorKeysTable`
 * 仍由 authorization-workspace.tsx 重新导出,宿主的导入路径不变。
 */
import { useState } from "react";
import { triggerBrowserDownload } from "../export/download";
import type { DownloadResultLabels } from "../export/download-result-labels";
import { reportDownloadResult } from "../export/report-download";
import { Button } from "../primitives/button";
import { Dialog } from "../primitives/dialog";
import { Field, Input } from "../primitives/field";
import { Section } from "../primitives/section";
import { toast } from "../toast";
import { HairlineGrid } from "./hairline-grid";
import type { AuthorizationWorkspaceLabels, EnterpriseAuthorizationAdapter, EnterpriseDescriptorKey, EnterpriseManifestOverview } from "./authorization-workspace";

/** Row separator — the `--hairline` token, so it follows the active appearance. */
const DESCRIPTOR_ROW_LINE = "rgb(var(--hairline))";

export function downloadManifest(manifest: EnterpriseManifestOverview | null, fileName: string, messages: Readonly<DownloadResultLabels>) {
  if (!manifest) return;
  reportDownloadResult(triggerBrowserDownload(`${JSON.stringify(manifest, null, 2)}\n`, fileName, "application/json"), messages);
}

export function EnterpriseDescriptorKeysTable({
  items,
  labels,
  onToggle,
  onDelete,
  testId = "authz-descriptor-keys",
}: {
  items: readonly EnterpriseDescriptorKey[];
  labels: Pick<AuthorizationWorkspaceLabels, "disable" | "enabled" | "delete" | "empty">;
  onToggle: (item: EnterpriseDescriptorKey) => void;
  onDelete: (item: EnterpriseDescriptorKey) => void;
  /** 表格容器;行内按钮为 `${testId}-toggle-<id>` / `${testId}-delete-<id>`。缺省 `authz-descriptor-keys`。 */
  testId?: string;
}) {
  return (
    <div
      className="max-w-full overflow-x-auto"
      style={{ maxWidth: "100%", overflowX: "auto" }}
      data-test-id={testId}
    >
      {/* min-width doubles as inline style: the overflow behavior test renders
          without any stylesheet, and the scroll contract must hold there too. */}
      <HairlineGrid<EnterpriseDescriptorKey>
        className="w-full min-w-130"
        style={{ minWidth: 520, width: "100%" }}
        showHeader={false}
        rowKey={(item) => item.id}
        dataSource={items}
        empty={labels.empty}
        columns={[
          // Unlike the other grids, descriptor rows use the stronger
          // `--hairline` token as their row separator (follows the appearance).
          {
            key: "name",
            dataIndex: "name",
            onCell: () => ({ className: "min-w-0 max-w-50 break-all", style: { maxWidth: 200, overflowWrap: "anywhere", borderBottomColor: DESCRIPTOR_ROW_LINE } }),
          },
          {
            key: "token",
            dataIndex: "tokenPrefix",
            onCell: () => ({ className: "min-w-0 break-all font-mono", style: { overflowWrap: "anywhere", borderBottomColor: DESCRIPTOR_ROW_LINE } }),
          },
          {
            key: "actions",
            onCell: () => ({ className: "whitespace-nowrap text-center", style: { borderBottomColor: DESCRIPTOR_ROW_LINE } }),
            render: (_, item) => (
              <>
                <Button variant="link" size="xs" onClick={() => onToggle(item)} testId={`${testId}-toggle-${item.id}`}>{item.active ? labels.disable : labels.enabled}</Button>
                <Button variant="ghost-danger" size="xs" onClick={() => onDelete(item)} testId={`${testId}-delete-${item.id}`}>{labels.delete}</Button>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

export function DescriptorKeys({ adapter, labels, items, onChange, canManage, testId }: { adapter: EnterpriseAuthorizationAdapter; labels: AuthorizationWorkspaceLabels; items: readonly EnterpriseDescriptorKey[]; onChange: (items: readonly EnterpriseDescriptorKey[]) => void; canManage: boolean; testId: string }) {
  const [createOpen, setCreateOpen] = useState(false); const [name, setName] = useState(""); const [token, setToken] = useState(""); const [deleteTarget, setDeleteTarget] = useState<EnterpriseDescriptorKey | null>(null);
  async function create() { if (!adapter.createDescriptorKey || !name.trim()) return; try { const result = await adapter.createDescriptorKey(name.trim()); onChange([...items, result.key]); setToken(result.token); } catch { toast.error(labels.loadFailed); } }
  async function toggle(item: EnterpriseDescriptorKey) { if (!adapter.updateDescriptorKey) return; try { const next = await adapter.updateDescriptorKey(item.id, !item.active); onChange(items.map((current) => current.id === item.id ? next : current)); } catch { toast.error(labels.loadFailed); } }
  async function remove() { if (!deleteTarget || !adapter.deleteDescriptorKey) return; try { await adapter.deleteDescriptorKey(deleteTarget.id); onChange(items.filter((item) => item.id !== deleteTarget.id)); setDeleteTarget(null); } catch { toast.error(labels.loadFailed); } }
  if (!canManage) return null;
  // Match catalog/snapshot overflow pattern with min-width scroll container.
  return (
    <Section title={labels.descriptorKeysTitle} description={labels.descriptorKeysDescription} actions={<Button variant="outline" size="sm" onClick={() => setCreateOpen(true)} testId={`${testId}-create`}>{labels.create}</Button>}>
      <EnterpriseDescriptorKeysTable
        items={items}
        labels={labels}
        onToggle={(item) => void toggle(item)}
        onDelete={setDeleteTarget}
        testId={testId}
      />
      <Dialog open={createOpen} onClose={() => { setCreateOpen(false); setToken(""); }} title={labels.descriptorKeysTitle} labels={{ close: labels.close }} size="sm" footer={token ? <Button variant="primary" onClick={() => { setCreateOpen(false); setToken(""); setName(""); }} testId={`${testId}-dialog-close`}>{labels.close}</Button> : <><Button variant="ghost" onClick={() => setCreateOpen(false)}>{labels.cancel}</Button><Button variant="primary" onClick={() => void create()} testId={`${testId}-submit`}>{labels.create}</Button></>}><div className="ui-stack-sm">{token ? <code className="block break-all" data-test-id={`${testId}-token`}>{token}</code> : <Field label={labels.name}><Input value={name} onChange={(event) => setName(event.target.value)} data-test-id={`${testId}-name`} /></Field>}</div></Dialog>
      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={labels.delete} labels={{ close: labels.close }} size="sm" footer={<><Button variant="ghost" onClick={() => setDeleteTarget(null)}>{labels.cancel}</Button><Button variant="danger" onClick={() => void remove()} testId={`${testId}-delete-confirm`}>{labels.confirm}</Button></>}><p>{deleteTarget?.name}</p></Dialog>
    </Section>
  );
}
