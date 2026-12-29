"use client";

import { AiConnectPanel, AiProposalCard, type AiProposal } from "@easy-enterprise/ui/ai-assistant";
import { Card } from "@easy-enterprise/ui/primitives/card";

import { Demo, StateGrid, Variant } from "../demo";
import { DEMO_ORDER, demoApply, demoCheck, demoDismiss } from "./ai-assistant-fixtures";

/** 登记内容卡片单独使用,以及邮箱接入说明的三种状态。 */

const BASE: AiProposal = {
  id: "demo",
  title: "新增联系人",
  subject: "王小明",
  state: "pending",
  fields: [
    { key: "name", label: "姓名", kind: "text", required: true },
    { key: "phone", label: "电话", kind: "text", required: true, existing: "0512-5550 0100" },
  ],
  values: { name: "王小明", phone: "0512-5550 0188" },
};

const STATES: readonly { label: string; proposal: AiProposal; blockedBy?: string }[] = [
  { label: "待确认", proposal: BASE },
  { label: "缺项", proposal: { ...BASE, id: "missing", values: { name: "王小明", phone: null } } },
  { label: "整张卡片的问题", proposal: { ...BASE, id: "issue", issues: [{ level: "error", message: "该联系人已存在" }] } },
  { label: "提醒带链接", proposal: { ...BASE, id: "link", issues: [{ level: "warning", field: "phone", message: "与已有联系人相同", href: "/ai-proposal-card" }] } },
  { label: "依赖其他内容", proposal: { ...BASE, id: "depends" }, blockedBy: "新建客户" },
  { label: "已写入", proposal: { ...BASE, id: "applied", state: "applied", target: { href: "#/ai-proposal-card", label: "查看联系人" } } },
  { label: "已忽略", proposal: { ...BASE, id: "dismissed", state: "dismissed" } },
];

/** 写入前电话已在别处更新:拒绝写入,重新检查后给出新值。 */
const refuse = async () => ({ ok: false as const, changed: true });
const recheck = async () => ({ issues: [], values: { ...BASE.values, phone: "0512-5550 0199" } });

export default function AiProposalCardPage() {
  return (
    <>
      <Demo title="登记内容">
        <StateGrid columns={2}>
          {STATES.map(({ label, proposal, blockedBy }) => (
            <Variant key={proposal.id} label={label}>
              <AiProposalCard proposal={proposal} blockedBy={blockedBy} onApply={demoApply} onDismiss={demoDismiss} testId={`ai-card-${proposal.id}`} />
            </Variant>
          ))}
          <Variant label="更换客户后更新其他字段">
            <AiProposalCard proposal={DEMO_ORDER} onCheck={demoCheck} onApply={demoApply} onDismiss={demoDismiss} testId="ai-card-order" />
          </Variant>
          <Variant label="写入时内容已更新">
            <AiProposalCard proposal={{ ...BASE, id: "changed" }} onCheck={recheck} onApply={refuse} onDismiss={demoDismiss} testId="ai-card-changed" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="邮箱接入">
        <StateGrid>
          {(["consent", "none", "reauth"] as const).map((state) => (
            <Card key={state}>
              <AiConnectPanel state={state} href="#/ai-proposal-card" size="compact" testId={`ai-connect-${state}`} />
            </Card>
          ))}
        </StateGrid>
      </Demo>
    </>
  );
}
