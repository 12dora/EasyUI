"use client";

import { AppErrorState, Button, PageState, type AppErrorKind } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const ERROR_KINDS: ReadonlyArray<{ kind: AppErrorKind; title: string; description: string }> = [
  { kind: "notFound", title: "页面不存在", description: "链接可能已失效。" },
  { kind: "resourceUnavailable", title: "服务暂不可用", description: "请稍后重试。" },
  { kind: "unexpected", title: "出现异常", description: "已记录本次错误。" },
  { kind: "forbidden", title: "无权访问", description: "请联系管理员开通权限。" },
  { kind: "auth", title: "登录已过期", description: "请重新登录。" },
];

function RetryError() {
  const [loading, setLoading] = useState(false);
  const retry = () => {
    setLoading(true);
    window.setTimeout(() => setLoading(false), 1500);
  };
  return (
    <AppErrorState
      kind="unexpected"
      title="加载失败"
      description="网络连接中断。"
      requestId="req-7f3a91"
      requestIdLabel="请求编号"
      retry={{ label: "重试", onRetry: retry, busy: loading }}
    />
  );
}

export function AppErrorDemo() {
  return (
    <Demo title="AppErrorState" description="圆标是库图标(按类型:查找 / 警告三角 / 错误圆 / 钥匙),颜色走浅底上的 -ink 档,不再是字符「!」。">
      <StateGrid columns={3}>
        {ERROR_KINDS.map((item) => (
          <Variant key={item.kind} label={item.kind}>
            <AppErrorState kind={item.kind} title={item.title} description={item.description} />
          </Variant>
        ))}
        <Variant label="重试 + 请求编号">
          <RetryError />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

type PageMode = "loading" | "error" | "notFound" | "forbidden" | "ready";

const MODES: ReadonlyArray<{ mode: PageMode; label: string }> = [
  { mode: "loading", label: "加载中" },
  { mode: "error", label: "出错" },
  { mode: "notFound", label: "不存在" },
  { mode: "forbidden", label: "无权限" },
  { mode: "ready", label: "正常" },
];

export function PageStateDemo() {
  const [mode, setMode] = useState<PageMode>("loading");
  return (
    <Demo title="PageState" description="页面级状态切换:加载中用 PageLoadingSkeleton(缺省 200ms 后才出现,快速返回不闪),出错 / 不存在 / 无权限(`kind`)用 AppErrorState;状态之间淡入淡出,减少动态时直接切换;testId 派生 `-loading` / `-error`。">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {MODES.map((item) => (
            <Button
              key={item.mode}
              size="sm"
              variant={mode === item.mode ? "primary" : "outline"}
              onClick={() => setMode(item.mode)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <PageState
          loading={mode === "loading"}
          loadingVariant="detail"
          error={mode === "error" ? "加载失败" : undefined}
          kind={mode === "notFound" || mode === "forbidden" ? mode : undefined}
          title={mode === "forbidden" ? "无权访问合同" : "合同不存在"}
          description={mode === "forbidden" ? "请联系管理员开通权限。" : "可能已被删除。"}
          fallbackActions={<Button size="sm">返回列表</Button>}
          testId="page-state-demo"
        >
          <p className="text-body text-ink">合同 HT-2026-118 · 华东 · 王小明</p>
        </PageState>
      </div>
    </Demo>
  );
}
