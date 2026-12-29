"use client";

import { ActionMenu, Button, Checkbox, ConfirmAction, Dialog, DialogFormActions, DialogHeaderAside, InfoTooltip } from "@easy-enterprise/ui";
import { LineChart } from "@easy-enterprise/ui/charts";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const SIZES = ["sm", "md", "lg", "xl"] as const;
type DialogSize = (typeof SIZES)[number];

function SizedDialog({ size }: { size: DialogSize }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{size}</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="合同详情"
        eyebrow="HT-2026-118"
        size={size}
        footer={
          <Button variant="primary" onClick={() => setOpen(false)}>
            确定
          </Button>
        }
      >
        <p className="text-body text-ink-soft">客户:华东某制造企业 · 负责人:王小明</p>
      </Dialog>
    </>
  );
}

function FormDialog() {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const close = () => {
    setOpen(false);
    setError(null);
  };
  // 首次提交演示失败(错误在页脚按钮左侧),再次提交成功。
  const submit = () => {
    setSubmitting(true);
    setError(null);
    window.setTimeout(() => {
      setSubmitting(false);
      setAttempts((count) => count + 1);
      if (attempts === 0) setError("提交失败:审批流程暂不可用,请稍后重试。");
      else close();
    }, 1500);
  };
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        表单对话框
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="提交审批"
        busy={submitting}
        footer={
          <DialogFormActions
            cancelLabel="取消"
            submitLabel="提交"
            onCancel={close}
            onSubmit={submit}
            busy={submitting}
            error={error}
            testId="dialog-form-footer"
          />
        }
      >
        <DialogHeaderAside>
          <span className="text-caption text-ink-faint">草稿已保存</span>
        </DialogHeaderAside>
        <p className="text-body text-ink-soft">提交后进入合同审批流程,审批期间不可编辑。</p>
      </Dialog>
    </>
  );
}

function BlockedDialog() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>受阻 / 危险</Button>
      <Dialog
        open={open}
        onClose={close}
        title="删除客户"
        size="sm"
        footer={
          <DialogFormActions
            cancelLabel="取消"
            submitLabel="删除"
            submitVariant="danger"
            onCancel={close}
            onSubmit={close}
            blockedReason="该客户仍有 3 份进行中的合同"
          />
        }
      >
        <p className="text-body text-ink-soft">删除后不可恢复。</p>
      </Dialog>
    </>
  );
}

function LongDialog() {
  const [open, setOpen] = useState(false);
  const lines = Array.from({ length: 40 }, (_, index) => `审批记录 ${index + 1} · 张三 · 已通过`);
  return (
    <>
      <Button onClick={() => setOpen(true)}>长内容</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="华东区域 2026 年第三季度重点客户合同审批记录汇总"
      >
        <ul className="flex flex-col gap-1 text-body text-ink-soft">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}

const TREND = [
  { label: "7 月", value: 120 },
  { label: "8 月", value: 160 },
  { label: "9 月", value: 140 },
];

/** 模拟一次 3 秒的导出提交。 */
function slowExport(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 3000));
}

/** Esc 层栈:图表提示框、菜单、说明浮层、确认框都在外层对话框之上,每次 Esc 只收最上面一层。 */
function StackedDialog() {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [slow, setSlow] = useState(true);
  return (
    <>
      <Button onClick={() => setOpen(true)}>嵌套与 Esc</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="回款趋势" size="lg" testId="gallery-dialog-stack">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body text-ink">
            回款率 <InfoTooltip label="回款率">已回款金额 ÷ 应收金额。</InfoTooltip>
          </span>
          <ActionMenu items={[{ key: "export", label: "导出" }, { key: "share", label: "分享" }]} testId="gallery-dialog-stack-menu" />
          <Button size="sm" onClick={() => setConfirming(true)} testId="gallery-dialog-stack-export">
            导出
          </Button>
          <Checkbox label="导出耗时 3 秒" checked={slow} onChange={(event) => setSlow(event.target.checked)} />
        </div>
        <LineChart data={TREND} testId="gallery-dialog-stack-chart" />
        <ConfirmAction
          open={confirming}
          onClose={() => setConfirming(false)}
          title="导出回款趋势"
          description="导出提交中按 Esc 不会关闭确认框,也不会关掉下面的对话框。"
          tone="primary"
          labels={{ confirm: "导出" }}
          onConfirm={slow ? slowExport : () => undefined}
          testId="gallery-dialog-stack-confirm"
        />
      </Dialog>
    </>
  );
}

function EnglishDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>locale=&quot;en&quot;</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Contract" locale="en" testId="gallery-dialog-en">
        <p className="text-body text-ink-soft">The close button reads &quot;Close&quot;.</p>
      </Dialog>
    </>
  );
}

function LabelledDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>labels</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="预览" labels={{ close: "收起预览" }} testId="gallery-dialog-labels">
        <p className="text-body text-ink-soft">关闭按钮与遮罩的读屏名为「收起预览」。</p>
      </Dialog>
    </>
  );
}

function ExpandableDialog() {
  const [size, setSize] = useState<DialogSize | null>(null);
  const [expanded, setExpanded] = useState(false);
  const lines = Array.from({ length: 48 }, (_, index) => `展开明细行 ${index + 1} · 华东精密制造`);
  const openWith = (next: DialogSize) => {
    setExpanded(false);
    setSize(next);
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => openWith("sm")} testId="gallery-dialog-expand-sm">
          展开滚动(窄)
        </Button>
        <Button onClick={() => openWith("lg")} testId="gallery-dialog-expand-lg">
          展开滚动(宽)
        </Button>
      </div>
      <Dialog
        open={size !== null}
        onClose={() => setSize(null)}
        title="明细展开"
        size={size ?? "sm"}
        testId="gallery-dialog-expand"
        footer={
          <Button variant="primary" onClick={() => setSize(null)} testId="gallery-dialog-expand-ok">
            确定
          </Button>
        }
      >
        <div data-test-id="gallery-dialog-expand-probe" className="flex items-center justify-between border border-hairline px-3 py-2 text-body">
          <span>满宽正文基线</span>
          <Button size="sm" onClick={() => setExpanded((flag) => !flag)} testId="gallery-dialog-expand-toggle">
            {expanded ? "收起" : "展开明细"}
          </Button>
        </div>
        {expanded ? (
          <ul className="flex flex-col gap-1 text-body text-ink-soft">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </Dialog>
    </>
  );
}

export default function DialogPage() {
  return (
    <div data-gallery-page="dialog" className="flex flex-col gap-8">
      <Demo title="尺寸" description="标题 16px(低于页面 h1 的 22px);遮罩 45% 墨色、不模糊。侧滑面板同一套。">
        <div className="flex flex-wrap gap-2">
          {SIZES.map((size) => (
            <SizedDialog key={size} size={size} />
          ))}
        </div>
      </Demo>
      <Demo title="用法">
        <StateGrid columns={3}>
          <Variant label="DialogFormActions error + DialogHeaderAside(首次提交失败,页脚报错)">
            <FormDialog />
          </Variant>
          <Variant label="blockedReason + danger">
            <BlockedDialog />
          </Variant>
          <Variant label="长标题 / 长正文滚动">
            <LongDialog />
          </Variant>
          <Variant label="展开正文出现滚动条(不抖动、右缘对齐页脚)">
            <ExpandableDialog />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="Esc 层栈" description="图表提示框、菜单、说明浮层、确认框依次叠在上面;每次 Esc 只收最上面一层。勾选「导出耗时 3 秒」后点导出:提交中(busy)的确认框接住 Esc 但不关。">
        <StackedDialog />
      </Demo>
      <Demo title="文案" description="labels 逐键覆盖;locale 优先于 UiLocaleProvider。">
        <StateGrid columns={3}>
          <Variant label="locale">
            <EnglishDialog />
          </Variant>
          <Variant label="labels">
            <LabelledDialog />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
