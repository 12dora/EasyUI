"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AppErrorState, Button, Card, CardBody, Field, FormGrid, Input, InspectorSection, IssueList, PageLoadingSkeleton, issueAt, issuesUnder, type PathIssue } from "@easy-enterprise/ui";
import { DesignerWorkspace } from "@easy-enterprise/ui/primitives/designer-workspace";

import { Demo } from "../demo";

/* 设计器工作区陈列页:全屏三栏(组件库 | 画布 | 属性)与单栏模式(预览 / 加载 / 错误)、可折叠属性分组、按路径定位的问题汇总。假数据,不含拖放与保存。 */

/** 打开后的阶段:加载中 → 编辑 ↔ 预览;`error` 为加载失败。 */
type Phase = "loading" | "error" | "edit" | "preview";

const LOAD_DELAY_MS = 800;

interface DemoField {
  key: string;
  label: string;
}

const PALETTE = ["单行文本", "多行文本", "数字", "日期", "下拉选择", "人员"];

function validate(title: string, fields: readonly DemoField[]): PathIssue[] {
  const issues: PathIssue[] = [];
  if (!title.trim()) issues.push({ path: "title", message: "请填写表单名称" });
  fields.forEach((field, index) => {
    if (!field.label.trim()) issues.push({ path: `fields.${index}.label`, message: "请填写字段名称" });
  });
  return issues;
}

function Palette() {
  return (
    <div className="flex flex-col gap-2 p-3">
      <h2 className="px-1 text-caption font-medium text-ink-soft">组件库</h2>
      {PALETTE.map((name) => (
        <div key={name} className="rounded-[var(--radius-control)] border border-hairline px-3 py-2 text-body text-ink">
          {name}
        </div>
      ))}
    </div>
  );
}

interface CanvasProps {
  title: string;
  fields: readonly DemoField[];
  issues: readonly PathIssue[];
  selected: number | null;
  onSelect: (index: number | null) => void;
}

function Canvas({ title, fields, issues, selected, onSelect }: CanvasProps) {
  const jump = (issue: PathIssue) => {
    const match = /^fields\.(\d+)/.exec(issue.path);
    onSelect(match ? Number(match[1]) : null);
  };
  return (
    <div className="min-h-full px-6 py-6" onClick={() => onSelect(null)}>
      <IssueList issues={issues} onJump={jump} className="mb-3" testId="designer-demo-issues" />
      <Card size="lg" className="mx-auto max-w-2xl">
        <CardBody className="flex flex-col gap-3">
        <p className="text-section-title font-semibold text-ink">{title || "未命名表单"}</p>
        {fields.map((field, index) => (
          <button
            key={field.key}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onSelect(index);
            }}
            className={`rounded-[var(--radius-control)] border px-3 py-2 text-left text-body ${selected === index ? "border-[rgb(var(--amber))]" : "border-hairline"} ${issuesUnder(issues, `fields.${index}`).length ? "text-[rgb(var(--signal-ink))]" : "text-ink"}`}
          >
            {field.label || "（未命名字段）"}
          </button>
        ))}
        </CardBody>
      </Card>
    </div>
  );
}

function useDesignerDemo() {
  const [title, setTitle] = useState("采购申请");
  const [fields, setFields] = useState<DemoField[]>([
    { key: "f1", label: "申请人" },
    { key: "f2", label: "" },
    { key: "f3", label: "金额" },
  ]);
  const [selected, setSelected] = useState<number | null>(null);
  const issues = useMemo(() => validate(title, fields), [title, fields]);
  const rename = (index: number, label: string) => setFields((rows) => rows.map((row, at) => (at === index ? { ...row, label } : row)));
  return { title, setTitle, fields, rename, selected, setSelected, issues };
}

function Inspector({ demo }: { demo: ReturnType<typeof useDesignerDemo> }) {
  const index = demo.selected;
  const field = index === null ? null : demo.fields[index];
  if (field && index !== null) {
    return (
      <InspectorSection title="字段" forceOpen={issuesUnder(demo.issues, `fields.${index}`).length > 0} collapsible testId="designer-demo-field">
        <Field label="名称" error={issueAt(demo.issues, `fields.${index}.label`)}>
          <Input value={field.label} onChange={(event) => demo.rename(index, event.target.value)} />
        </Field>
      </InspectorSection>
    );
  }
  return (
    <>
      <InspectorSection title="基本" testId="designer-demo-form">
        <Field label="表单名称" error={issueAt(demo.issues, "title")}>
          <Input value={demo.title} onChange={(event) => demo.setTitle(event.target.value)} />
        </Field>
      </InspectorSection>
      <InspectorSection title="高级" collapsible defaultOpen={false} testId="designer-demo-advanced">
        <p className="text-caption text-ink-faint">提交后可撤回、允许代填等开关放在这里。</p>
      </InspectorSection>
    </>
  );
}

function Preview({ title, fields }: { title: string; fields: readonly DemoField[] }) {
  return (
    <div className="px-6 py-6">
      <Card size="lg" className="mx-auto max-w-xl">
        <CardBody className="flex flex-col gap-3">
          <p className="text-section-title font-semibold text-ink">{title || "未命名表单"}</p>
          <FormGrid>
            {fields.map((field) => (
              <Field key={field.key} label={field.label || "（未命名字段）"}>
                <Input placeholder="填写人在这里输入" />
              </Field>
            ))}
          </FormGrid>
        </CardBody>
      </Card>
    </div>
  );
}

/** 打开时先加载;`failFirst` 时第一次加载失败,重试后成功。 */
function usePhase(failFirst: boolean) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (phase !== "loading") return undefined;
    const timer = window.setTimeout(() => setPhase(failFirst && attempt === 0 ? "error" : "edit"), LOAD_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [phase, attempt, failFirst]);
  const retry = () => {
    setAttempt((n) => n + 1);
    setPhase("loading");
  };
  return { phase, setPhase, retry };
}

function singleView(phase: Phase, retry: () => void, preview: ReactNode): ReactNode {
  if (phase === "loading") return <PageLoadingSkeleton rowCount={4} testId="designer-demo-loading" />;
  if (phase === "error") {
    return <AppErrorState kind="unexpected" title="表单加载失败" description="网络异常，请重试。" retry={{ label: "重试", onRetry: retry }} />;
  }
  return phase === "preview" ? preview : undefined;
}

function DesignerDemo({ failFirst, onClose }: { failFirst: boolean; onClose: () => void }) {
  const demo = useDesignerDemo();
  const { phase, setPhase, retry } = usePhase(failFirst);
  const name = `表单设计 · ${demo.title || "未命名表单"}`;
  const editable = phase === "edit" || phase === "preview";
  const bar = (
    <div className="flex h-12 shrink-0 items-center justify-between border-b border-hairline bg-paper px-4">
      <span className="text-body font-medium text-ink">{name}</span>
      <div className="flex gap-2">
        {editable ? (
          <Button variant="outline" size="sm" onClick={() => setPhase(phase === "preview" ? "edit" : "preview")} testId="designer-demo-preview">
            {phase === "preview" ? "继续编辑" : "预览"}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={onClose} testId="designer-demo-close">
          返回
        </Button>
      </div>
    </div>
  );
  const view = singleView(phase, retry, <Preview title={demo.title} fields={demo.fields} />);
  if (!editable) return <DesignerWorkspace testId="designer-demo" aria-label={name} bar={bar} view={view} />;
  return (
    <DesignerWorkspace
      testId="designer-demo"
      aria-label={name}
      bar={bar}
      view={view}
      palette={<Palette />}
      canvas={<Canvas title={demo.title} fields={demo.fields} issues={demo.issues} selected={demo.selected} onSelect={demo.setSelected} />}
      inspector={<Inspector demo={demo} />}
    />
  );
}

export default function DesignerPage() {
  const [open, setOpen] = useState<"normal" | "fail" | null>(null);
  return (
    <div data-gallery-page="designer" className="flex flex-col gap-8">
      <Demo
        title="全屏设计器"
        description="盖住外壳并让外壳不可交互(模态层，读屏名取 aria-label);Esc 不关闭。先加载，再进三栏；「预览」切到单栏，返回编辑时画布与属性状态保留。点「N 个问题」跳到第一个问题，有问题的属性分组不能折上。"
        testId="designer-open"
      >
        <div className="flex gap-2">
          <Button onClick={() => setOpen("normal")} testId="designer-open-button">
            打开设计器
          </Button>
          <Button variant="outline" onClick={() => setOpen("fail")} testId="designer-open-fail-button">
            打开(加载失败)
          </Button>
        </div>
        {open ? <DesignerDemo failFirst={open === "fail"} onClose={() => setOpen(null)} /> : null}
      </Demo>
      <Demo title="属性分组" description="普通小标题、可折叠、强制展开。" testId="designer-sections">
        <Card flush className="max-w-[22rem]">
          <InspectorSection title="基本">
            <p className="text-body text-ink">始终展开</p>
          </InspectorSection>
          <InspectorSection title="显示规则" collapsible defaultOpen={false}>
            <p className="text-body text-ink">点标题展开 / 收起</p>
          </InspectorSection>
          <InspectorSection title="校验" collapsible defaultOpen={false} forceOpen>
            <p className="text-body text-[rgb(var(--signal-ink))]">有问题时强制展开</p>
          </InspectorSection>
        </Card>
      </Demo>
    </div>
  );
}
