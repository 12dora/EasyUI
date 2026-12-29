"use client";

import { ActionMenu, ActionRow, Button, Dialog, Field, Input, SlideOver, useGuardedClose, useSlideOverEntered } from "@easy-enterprise/ui";
import { useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { SlideOverColumnFields, SlideOverColumnsDemo } from "./slide-over-columns-demo";
import { SlideOverFormDemo } from "./slide-over-form-demo";
import { SlideOverSelectionDemo, SlideOverSkeletonDemo } from "./slide-over-selection-demo";

interface SheetDemoProps {
  side: "left" | "right";
  trigger: string;
  widthClass?: string;
  long?: boolean;
}

function SheetDemo({ side, trigger, widthClass, long = false }: SheetDemoProps) {
  const [open, setOpen] = useState(false);
  const saveRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const lines = Array.from({ length: long ? 40 : 3 }, (_, index) => `跟进记录 ${index + 1} · 王小明`);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{trigger}</Button>
      <SlideOver
        open={open}
        onClose={close}
        side={side}
        label="客户详情"
        widthClass={widthClass}
        initialFocusRef={saveRef}
        testId={`gallery-slide-over-${side}`}
      >
        <header className="border-b border-hairline px-4 py-3">
          <h2 className="text-card-title font-semibold text-ink">客户详情</h2>
        </header>
        <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-4 py-3 text-body text-ink-soft">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <footer className="border-t border-hairline px-4 py-3">
          <ActionRow>
            <Button onClick={close}>取消</Button>
            <Button ref={saveRef} variant="primary" onClick={close}>
              保存
            </Button>
          </ActionRow>
        </footer>
      </SlideOver>
    </>
  );
}

const SIZE_LABELS = { sm: "小号", md: "中号", lg: "大号", xl: "特大", "2xl": "超大" } as const;

function StructuredDemo({ size, busy = false }: { size: "sm" | "md" | "lg" | "xl" | "2xl"; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{busy ? "提交中" : SIZE_LABELS[size]}</Button>
      <SlideOver
        open={open}
        onClose={close}
        size={size}
        busy={busy}
        eyebrow="客户"
        title="杭州示例科技有限公司"
        description="最近 30 天的跟进记录与待办;保存后同步到客户档案。"
        actions={<Button size="sm">编辑</Button>}
        footer={
          <ActionRow>
            <Button onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" onClick={close} disabled={busy}>
              保存
            </Button>
          </ActionRow>
        }
        testId={`gallery-slide-over-${size}${busy ? "-busy" : ""}`}
      >
        {Array.from({ length: 24 }, (_, index) => (
          <p key={index} className="text-body text-ink-soft">
            跟进记录 {index + 1} · 张三
          </p>
        ))}
      </SlideOver>
    </>
  );
}

/** 侧滑里的菜单与对话框:第一次 Esc 关菜单(或对话框),第二次才关侧滑。 */
function LayeredDemo() {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>菜单 + 对话框</Button>
      <SlideOver
        open={open}
        onClose={() => setOpen(false)}
        title="跟进记录"
        actions={<ActionMenu items={[{ key: "archive", label: "归档", onSelect: () => setConfirm(true) }]} testId="gallery-slide-over-layered-menu" />}
        testId="gallery-slide-over-layered"
      >
        <p className="text-body text-ink-soft">打开菜单后按 Esc 逐层关闭。</p>
        <Dialog open={confirm} onClose={() => setConfirm(false)} title="归档记录" size="sm" testId="gallery-slide-over-layered-dialog">
          <p className="text-body text-ink-soft">按 Esc 仅关闭此对话框。</p>
        </Dialog>
      </SlideOver>
    </>
  );
}

/** 新建表单:输入过内容后,× / Esc / 遮罩 / 页脚「取消」都先问「放弃未保存的修改？」。 */
function GuardedFormDemo() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const close = () => {
    setOpen(false);
    setName("");
  };
  const guard = { when: name.trim() !== "", testId: "gallery-slide-over-guard-confirm" };
  const { requestClose, dialog } = useGuardedClose(close, guard);
  return (
    <>
      <Button onClick={() => setOpen(true)}>新建客户</Button>
      <SlideOver
        open={open}
        onClose={close}
        confirmClose={guard}
        size="2xl"
        title="新建客户"
        footer={
          <ActionRow>
            <Button onClick={requestClose} testId="gallery-slide-over-guard-cancel">
              取消
            </Button>
            <Button variant="primary" onClick={close}>
              保存
            </Button>
          </ActionRow>
        }
        testId="gallery-slide-over-guard"
      >
        <Field label="客户名称">
          <Input value={name} onChange={(event) => setName(event.target.value)} testId="gallery-slide-over-guard-name" />
        </Field>
        {dialog}
      </SlideOver>
    </>
  );
}

/** 正文里读入场信号:入场期间显示「入场中」,之后换成「已入场」。 */
function EnteredBadge() {
  const entered = useSlideOverEntered();
  return (
    <p className="text-body text-ink-soft" data-test-id="gallery-slide-over-entered-state">
      {entered ? "权限列表已加载" : "正在加载权限…"}
    </p>
  );
}

/** 重正文延后到入场动画之后:之前是固定高度占位。 */
function DeferredDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>延后加载正文</Button>
      <SlideOver
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title="权限矩阵"
        description="共 30 项角色权限配置"
        deferBody={{ minHeight: "20rem" }}
        testId="gallery-slide-over-deferred"
      >
        <EnteredBadge />
        {Array.from({ length: 30 }, (_, index) => (
          <p key={index} className="text-body text-ink-soft">
            权限项 {index + 1} · 李四
          </p>
        ))}
      </SlideOver>
    </>
  );
}

function EnglishDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>English</Button>
      <SlideOver open={open} onClose={() => setOpen(false)} title="Follow-ups" locale="en" testId="gallery-slide-over-en">
        <p className="text-body text-ink-soft">The close button reads &quot;Close&quot;.</p>
      </SlideOver>
    </>
  );
}

export default function SlideOverPage() {
  return (
    <div data-gallery-page="slide-over" className="flex flex-col gap-8">
      <Demo title="侧滑面板" description="按 Esc 或点击遮罩关闭，打开时聚焦保存按钮。">
        <StateGrid columns={3}>
          <Variant label="右侧">
            <SheetDemo side="right" trigger="右侧打开" />
          </Variant>
          <Variant label="左侧">
            <SheetDemo side="left" trigger="左侧打开" />
          </Variant>
          <Variant label="加宽长内容">
            <SheetDemo side="right" trigger="加宽打开" widthClass="w-[min(36rem,100vw)]" long />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="结构化面板" description="支持五档宽度，提交中锁定关闭操作。">
        <StateGrid columns={3}>
          {(["sm", "md", "lg", "xl", "2xl"] as const).map((size) => (
            <Variant key={size} label={SIZE_LABELS[size]}>
              <StructuredDemo size={size} />
            </Variant>
          ))}
          <Variant label="提交中">
            <StructuredDemo size="md" busy />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="侧滑短表单">
        <StateGrid columns={3}>
          <Variant label="小号单列">
            <SlideOverFormDemo size="sm" />
          </Variant>
          <Variant label="中号两列">
            <SlideOverFormDemo size="md" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo
        title="多列单据表单"
        description="超宽面板下四列等宽排列，长字段跨两列。"
        testId="slide-over-columns"
      >
        <div className="flex flex-col gap-4">
          <SlideOverColumnsDemo />
          <Variant label="同宽内联预览" className="max-w-[57rem]">
            <SlideOverColumnFields testId="slide-over-columns-inline" />
          </Variant>
        </div>
      </Demo>
      <Demo title="叠层与交互">
        <StateGrid columns={3}>
          <Variant label="菜单与对话框">
            <LayeredDemo />
          </Variant>
          <Variant label="English">
            <EnglishDemo />
          </Variant>
          <Variant label="关闭前确认">
            <GuardedFormDemo />
          </Variant>
          <Variant label="延后加载正文">
            <DeferredDemo />
          </Variant>
          <SlideOverSelectionDemo />
          <SlideOverSkeletonDemo />
        </StateGrid>
      </Demo>
    </div>
  );
}
