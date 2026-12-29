"use client";

import { Button, InlineErrorBanner, InlineNotice, type InlineNoticeTone } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const TONES: ReadonlyArray<{ tone: InlineNoticeTone; title: string; message: string }> = [
  { tone: "info", title: "提示", message: "数据每 15 分钟同步一次。" },
  { tone: "success", title: "已保存", message: "合同 HT-2026-118 已提交审批。" },
  { tone: "warning", title: "即将到期", message: "3 份合同将在 7 天内到期。" },
  { tone: "error", title: "加载失败", message: "网络连接中断,请稍后重试。" },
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
    <Demo title="出现与收起" description="`open` 切换:展开 + 淡入、收起 + 淡出,下方内容平滑让位;首屏里就在的通知不播,条件渲染稍后出现的会展开,直接卸载没有退场。动效级别 none / 系统减少动态时直接切换。">
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen((value) => !value)} testId="notice-open-toggle">
            {open ? "收起" : "显示失败提示"}
          </Button>
        </div>
        <InlineErrorBanner open={open} message="保存失败,请稍后重试。" testId="notice-open" />
        <p className="text-caption text-ink-soft">通知下方的内容。</p>
      </div>
    </Demo>
  );
}

export default function NoticePage() {
  return (
    <div data-gallery-page="notice" className="flex flex-col gap-8">
      <Demo title="色调" description="每个色调 = 库图标 + 3px 左色条 + 实色浅底;文字、图标、色条同为该色调的 -ink 档(浅底上 ≥ 4.5:1),正文 14px。">
        <StateGrid columns={2}>
          {TONES.map((item) => (
            <Variant key={item.tone} label={item.tone}>
              <InlineNotice tone={item.tone} title={item.title} message={item.message} />
            </Variant>
          ))}
        </StateGrid>
      </Demo>
      <Demo title="单行" description="没有标题时图标与整行垂直居中。">
        <div className="flex flex-col gap-3">
          {TONES.map((item) => (
            <InlineNotice key={item.tone} tone={item.tone} message={item.message} />
          ))}
        </div>
      </Demo>
      <Demo title="带动作的提示" description="动作写在 `action` / `actionLabel` 上:白色描边按钮,在条内最右,整条垂直居中;可以有多个。提示里不放主按钮,不在提示外另起一排。">
        <StateGrid columns={2}>
          <Variant label="单个动作(actionLabel + onAction)">
            <InlineNotice tone="warning" message="客户资料不完整,补充后才能提交。" actionLabel="补充资料" onAction={() => undefined} />
          </Variant>
          <Variant label="两个动作(action 传多个描边按钮)">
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
          <Variant label="标题 + 动作(图标对齐标题行,动作居中)">
            <InlineNotice
              tone="error"
              title="同步失败"
              message="上游接口返回超时,本次同步的记录均未写入。"
              actionLabel="重试"
              onAction={() => undefined}
            />
          </Variant>
          <Variant label="长消息换行(动作仍在最右)">
            <InlineNotice
              tone="warning"
              message="华东区域 2026 年第三季度全部客户回款明细与 ERP 应收单存在 37 条金额差异,请核对后再提交本月结算,否则会影响账务核对。"
              actionLabel="查看差异"
              onAction={() => undefined}
            />
          </Variant>
          <Variant label="窄容器:文字不足 16rem 时动作折到下一行并靠右">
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
          <Variant label="layout=inline(按内容收缩的短横幅,不换行)">
            <div className="w-fit max-w-full">
              <InlineNotice tone="info" layout="inline" message="正在以张三身份查看" actionLabel="退出" onAction={() => undefined} />
            </div>
          </Variant>
          <Variant label="加载失败 → 重试(点击计数)">
            <RetryNotice />
          </Variant>
        </StateGrid>
      </Demo>
      <OpenDemo />
      <Demo title="InlineErrorBanner / 长文本">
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
