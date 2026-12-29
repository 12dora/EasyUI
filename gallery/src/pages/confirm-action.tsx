"use client";

import { Button, ConfirmAction, ConfirmFacts, ConfirmLines, toast, type ConfirmActionProps, type ConfirmImpact, type ConfirmLinesColumn } from "@easy-enterprise/ui";
import { toastError, type ErrorCopy } from "@easy-enterprise/ui/errors";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const LABELS = { confirm: "删除", cancel: "取消", close: "关闭" } as const;

const CONSEQUENCES = ["3 份进行中的合同将解除关联", "历史拜访记录保留"] as const;

const ERROR_COPY: ErrorCopy = {
  fallback: "操作失败,请稍后重试",
  status: { 409: "客户已被他人修改,请刷新后重试" },
  network: "网络连接中断,请检查网络后重试",
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function conflictAfter(ms: number): Promise<never> {
  return new Promise((_, reject) => window.setTimeout(() => reject({ status: 409, code: "CUSTOMER_CHANGED" }), ms));
}

type DemoConfig = Omit<ConfirmActionProps, "open" | "onClose">;

/** 触发按钮 + 受控 ConfirmAction。 */
function ConfirmDemo({ trigger, config }: { trigger: string; config: DemoConfig }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{trigger}</Button>
      <ConfirmAction {...config} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const DANGER: DemoConfig = {
  title: "删除客户「华东精工」",
  description: "删除后无法恢复。",
  consequences: CONSEQUENCES,
  labels: LABELS,
  onConfirm: () => {
    toast.success("已删除客户");
  },
};

const TYPE_TO_CONFIRM: DemoConfig = {
  ...DANGER,
  confirmText: {
    expected: "华东精工",
    label: "请输入客户名称「华东精工」以确认",
    placeholder: "华东精工",
    mismatchReason: "客户名称不一致",
  },
};

const ASYNC_OK: DemoConfig = {
  ...DANGER,
  description: "提交后约 1 秒完成,期间不可关闭。",
  onConfirm: () => wait(800).then(() => toast.success("已删除客户")),
};

const ASYNC_FAIL: DemoConfig = {
  ...DANGER,
  description: "服务端返回 409,对话框保持打开并提示原因。",
  onConfirm: () => conflictAfter(800),
  onError: (error) => toastError(error, ERROR_COPY),
};

const BLOCKED: DemoConfig = {
  ...DANGER,
  consequences: undefined,
  blockedReason: "该客户仍有 3 份进行中的合同",
};

const ORDERS = Array.from({ length: 7 }, (_, i) => ({ id: `SO-${1001 + i}`, label: `SO-${1001 + i}`, hint: "进行中", href: "#confirm-action" }));

function impactAfter(ms: number, impact: ConfirmImpact): (signal: AbortSignal) => Promise<ConfirmImpact> {
  return () => wait(ms).then(() => impact);
}

const IMPACT_OK: DemoConfig = {
  ...DANGER,
  consequences: undefined,
  description: "打开时评估影响范围,评估期间不可确认。",
  testId: "confirm-impact-demo",
  load: impactAfter(900, {
    counts: [
      { id: "orders", label: "关联订单", value: 7 },
      { id: "contacts", label: "联系人", value: 3 },
    ],
    groups: [{ id: "orders", title: "关联订单", items: ORDERS }],
  }),
};

const IMPACT_BLOCKED: DemoConfig = {
  ...DANGER,
  consequences: undefined,
  load: impactAfter(600, { blocked: "仍有 7 张进行中的订单,不能删除", groups: [{ title: "进行中的订单", items: ORDERS }] }),
};

const IMPACT_FAIL: DemoConfig = {
  ...DANGER,
  consequences: undefined,
  load: () => wait(600).then(() => Promise.reject(new Error("impact"))),
};

// 影响面列表较长时用宽一档的对话框;尺寸与 Dialog.size 同一套。
const IMPACT_WIDE: DemoConfig = { ...IMPACT_OK, size: "lg", testId: "confirm-impact-wide" };

const PRIMARY: DemoConfig = {
  title: "提交审批",
  description: "提交后进入合同审批流程,审批期间不可编辑。",
  labels: { confirm: "提交", cancel: "取消", close: "关闭" },
  tone: "primary",
  onConfirm: () => {
    toast.success("已提交审批");
  },
};

interface WriteLine {
  id: string;
  model: string;
  qty: string;
  pack: string;
  price: string;
  amount: string;
  warehouse: string;
}

const WRITE_LINES: WriteLine[] = [
  { id: "1", model: "铝合金型材 PA-10", qty: "10,000 kg", pack: "20 托", price: "¥8.00", amount: "¥80,000.00", warehouse: "成品仓" },
  { id: "2", model: "精密紧固件 B-20", qty: "20,000 kg", pack: "800 箱 · 25 kg", price: "¥10.00", amount: "¥200,000.00", warehouse: "成品仓" },
];

const WRITE_COLUMNS: ConfirmLinesColumn<WriteLine>[] = [
  { key: "model", title: "客户型号", render: (row) => row.model },
  { key: "qty", title: "数量", numeric: true, render: (row) => row.qty },
  { key: "pack", title: "件数", render: (row) => row.pack },
  { key: "price", title: "含税单价", numeric: true, render: (row) => row.price },
  { key: "amount", title: "价税合计", numeric: true, render: (row) => row.amount },
  { key: "warehouse", title: "仓库", render: (row) => row.warehouse },
];

/** 写入外部系统:摘要(要素 + 明细 + 合计)在独立滚动区,确认按钮写动作本身。 */
const WRITE_ERP: DemoConfig = {
  title: "写入 ERP 销售订单",
  description: "合同尚未回传双签,写入后由内勤跟进回传。",
  preview: (
    <>
      <ConfirmFacts
        testId="confirm-write-facts"
        items={[
          { key: "type", label: "单据", value: "销售订单" },
          { key: "company", label: "公司", value: "示例科技有限公司" },
          { key: "customer", label: "客户", value: "示例客户" },
          { key: "contract", label: "合同", value: "HT202611046" },
          { key: "date", label: "订单日期", value: "2026-11-24" },
          { key: "salesman", label: "业务员", value: "王小明" },
        ]}
      />
      <ConfirmLines<WriteLine>
        testId="confirm-write-lines"
        aria-label="明细"
        columns={WRITE_COLUMNS}
        rows={WRITE_LINES}
        rowKey={(row) => row.id}
        totals={{ qty: "30,000 kg", amount: "¥280,000.00" }}
      />
    </>
  ),
  consequences: ["写入后在 ERP 生成销售订单并审核"],
  labels: { confirm: "写入 ERP", cancel: "取消", close: "关闭" },
  tone: "primary",
  testId: "confirm-write",
  onConfirm: () => wait(800).then(() => toast.success("已写入 ERP")),
};

export default function ConfirmActionPage() {
  return (
    <div data-gallery-page="confirm-action" className="flex flex-col gap-8">
      <Demo title="危险操作" description="默认 tone=danger,焦点落在「取消」。">
        <StateGrid columns={3}>
          <Variant label="后果摘要">
            <ConfirmDemo trigger="删除客户" config={DANGER} />
          </Variant>
          <Variant label="输入确认(confirmText)">
            <ConfirmDemo trigger="输入名称后删除" config={TYPE_TO_CONFIRM} />
          </Variant>
          <Variant label="外部阻断(blockedReason)">
            <ConfirmDemo trigger="删除(受阻)" config={BLOCKED} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="异步确认" description="onConfirm 返回 promise:进行中保持 busy;成功后关闭,失败留在对话框内交给 onError。">
        <StateGrid columns={3}>
          <Variant label="成功(800 ms)">
            <ConfirmDemo trigger="异步删除" config={ASYNC_OK} />
          </Variant>
          <Variant label="失败 → toastError">
            <ConfirmDemo trigger="异步删除(失败)" config={ASYNC_FAIL} />
          </Variant>
          <Variant label="tone=primary">
            <ConfirmDemo trigger="提交审批" config={PRIMARY} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="写入外部系统" description="preview:ConfirmFacts(单据要素)+ ConfirmLines(明细,数值列右对齐,合计行)放在独立滚动区,说明、后果与按钮始终可见;有 preview 时缺省 lg;确认按钮写动作本身(「写入 ERP」)。">
        <StateGrid columns={3}>
          <Variant label="摘要 + 明细 + 合计">
            <ConfirmDemo trigger="写入 ERP" config={WRITE_ERP} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="异步影响面" description="load 打开才请求、每次打开重新评估;评估部件按需加载。评估中、失败与 impact.blocked 都阻断确认;每组最多 5 条,其余折成 +N;各部分 testId 为 `${testId}-impact-…`。">
        <StateGrid columns={3}>
          <Variant label="计数 + 关联记录">
            <ConfirmDemo trigger="删除(评估影响)" config={IMPACT_OK} />
          </Variant>
          <Variant label="impact.blocked">
            <ConfirmDemo trigger="删除(影响面阻断)" config={IMPACT_BLOCKED} />
          </Variant>
          <Variant label="加载失败 → 重试">
            <ConfirmDemo trigger="删除(评估失败)" config={IMPACT_FAIL} />
          </Variant>
          <Variant label="size=lg">
            <ConfirmDemo trigger="删除(宽对话框)" config={IMPACT_WIDE} />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
