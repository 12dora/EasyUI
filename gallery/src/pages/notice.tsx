"use client";

import { Button, InlineErrorBanner, InlineNotice, type InlineNoticeTone } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const TONES: ReadonlyArray<{ tone: InlineNoticeTone; label: string; title: string; message: string }> = [
  { tone: "info", label: "信息", title: "提示", message: "数据每 15 分钟同步一次。" },
  { tone: "success", label: "成功", title: "已保存", message: "合同 HT-2026-118 已提交审批。" },
  { tone: "warning", label: "警告", title: "即将到期", message: "3 份合同将在 7 天内到期。" },
  { tone: "error", label: "错误", title: "加载失败", message: "网络连接中断,请稍后重试。" },
];

function RetryNotice() {
  const [count, setCount] = useState(0);
  return (
    <InlineErrorBanner
      message={count === 0 ? "加载失败。" : `已重试 ${count} 次。`}
      actionLabel="重试"
      onAction={() => setCount((value) => value + 1)}
    />
  );
}

function OpenDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Demo title="出现与收起">
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen((value) => !value)} testId="notice-open-toggle">
            {open ? "收起" : "显示失败提示"}
          </Button>
        </div>
        <InlineErrorBanner open={open} message="保存失败,请稍后重试。" testId="notice-open" />
        <p className="text-caption text-ink-soft">当前单据草稿已自动暂存。</p>
      </div>
    </Demo>
  );
}

export default function NoticePage() {
  return (
    <div data-gallery-page="notice" className="flex flex-col gap-8">
      <Demo title="色调">
        <StateGrid columns={2}>
          {TONES.map((item) => (
            <Variant key={item.tone} label={item.label}>
              <InlineNotice tone={item.tone} title={item.title} message={item.message} />
            </Variant>
          ))}
        </StateGrid>
      </Demo>
      <Demo title="单行">
        <div className="flex flex-col gap-3">
          {TONES.map((item) => (
            <InlineNotice key={item.tone} tone={item.tone} message={item.message} />
          ))}
        </div>
      </Demo>
      <Demo title="带操作提示" description="右侧可放一个或多个操作按钮。">
        <StateGrid columns={2}>
          <Variant label="单个操作">
            <InlineNotice tone="warning" message="客户资料不完整,补充后才能提交。" actionLabel="补充资料" onAction={() => undefined} />
          </Variant>
          <Variant label="多个操作">
            <InlineNotice
              tone="info"
              message="ERP 发货单已录入,待内勤审核。"
              action={
                <>
                  <Button size="sm" variant="outline">查看</Button>
                  <Button size="sm" variant="outline">催办</Button>
                </>
              }
            />
          </Variant>
          <Variant label="标题与操作">
            <InlineNotice
              tone="error"
              title="同步失败"
              message="上游接口返回超时,本次同步的记录均未写入。"
              actionLabel="重试"
              onAction={() => undefined}
            />
          </Variant>
          <Variant label="长消息换行">
            <InlineNotice
              tone="warning"
              message="华东区域 2026 年第三季度全部客户回款明细与 ERP 应收单存在 37 条金额差异,请核对后再提交本月结算,否则会影响账务核对。"
              actionLabel="查看差异"
              onAction={() => undefined}
            />
          </Variant>
          <Variant label="窄容器折行">
            <div className="max-w-[18rem]">
              <InlineNotice
                tone="warning"
                message="合同未关联 ERP 销售订单。"
                action={
                  <>
                    <Button size="sm" variant="outline">关联订单</Button>
                    <Button size="sm" variant="outline">忽略</Button>
                  </>
                }
              />
            </div>
          </Variant>
          <Variant label="行内短横幅">
            <div className="w-fit max-w-full">
              <InlineNotice tone="info" layout="inline" message="正在以张三身份查看" actionLabel="退出" onAction={() => undefined} />
            </div>
          </Variant>
          <Variant label="失败重试">
            <RetryNotice />
          </Variant>
        </StateGrid>
      </Demo>
      <OpenDemo />
      <Demo title="错误横幅">
        <StateGrid columns={2}>
          <Variant label="仅消息">
            <InlineErrorBanner message="保存失败。" />
          </Variant>
          <Variant label="长文本">
            <InlineErrorBanner
              title="同步失败"
              message="华东区域 2026 年第三季度全部客户回款明细同步失败,上游接口返回超时,本次同步的 1,284 条记录均未写入。"
            />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
