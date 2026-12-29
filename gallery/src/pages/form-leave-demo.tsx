import {
  ActionRow,
  Button,
  Checkbox,
  Dialog,
  Field,
  FormFooter,
  FormSection,
  Input,
  UnsavedChangesProvider,
  useLeaveConfirmation,
  useUnsavedChanges,
} from "@easy-enterprise/ui";
import { EasyRouterProvider, type NavigateOptions } from "@easy-enterprise/ui/router";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * 离开确认:页面登记自己的「保存并离开 / 发布并离开」(useUnsavedChanges 的 save / saveLabel)与标题 / 说明(title / description),
 * 可去掉「放弃」(discard: false)。站内链接由 Provider 自己拦,确认后经 EasyRouterProvider 跳转(这里只记一行状态),
 * 链接的 replace 照样带上;切换语言这类代码跳转走 confirmLeave。
 * 「发布前选范围」:保存弹出页面自己的对话框 —— 离开确认在点「发布并离开」时已收起,不会叠在下面。
 */

const SAVE_DELAY_MS = 800;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

interface DraftState {
  saved: string;
  draft: string;
  failSave: boolean;
  publish: boolean;
  askScope: boolean;
  noDiscard: boolean;
  status: string;
}

type Patch = (patch: Partial<DraftState>) => void;

function LeaveOptions({ state, setState }: { state: DraftState; setState: Patch }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      <Checkbox label="模拟保存失败" checked={state.failSave} onChange={(event) => setState({ failSave: event.target.checked })} />
      <Checkbox label="发布类页面" checked={state.publish} onChange={(event) => setState({ publish: event.target.checked })} />
      <Checkbox
        label="发布前选范围"
        checked={state.askScope}
        onChange={(event) => setState({ askScope: event.target.checked })}
        testId="gallery-leave-ask-scope"
      />
      <Checkbox
        label="不允许放弃(只能提交或留下)"
        checked={state.noDiscard}
        onChange={(event) => setState({ noDiscard: event.target.checked })}
        testId="gallery-leave-no-discard"
      />
    </div>
  );
}

function LeaveForm({ state, setState, save }: { state: DraftState; setState: Patch; save: () => Promise<boolean> }) {
  useUnsavedChanges(state.draft !== state.saved, {
    save,
    saveLabel: state.publish ? "发布并离开" : undefined,
    title: state.publish ? "公告尚未发布" : undefined,
    description: state.publish ? "发布后成员才能看到本次修改。" : undefined,
    discard: !state.noDiscard,
  });
  const { confirmLeave } = useLeaveConfirmation();
  async function switchLocale() {
    if (await confirmLeave()) setState({ status: "已切换到 English" });
  }
  return (
    <FormSection title="公告" surface="card">
      <Field label="标题" htmlFor="gallery-leave-title">
        <Input id="gallery-leave-title" value={state.draft} onChange={(event) => setState({ draft: event.target.value, status: "" })} />
      </Field>
      <LeaveOptions state={state} setState={setState} />
      <FormFooter placement="card" align="between">
        <span className="text-caption text-ink-faint" data-test-id="gallery-leave-status">
          {state.status || (state.draft !== state.saved ? "有未保存的修改" : "")}
        </span>
        <span className="flex items-center gap-2">
          <Button variant="ghost" type="button" onClick={() => void switchLocale()} testId="gallery-leave-locale">
            English
          </Button>
          <Button variant="ghost" href="/notices" replace testId="gallery-leave-back">
            返回列表
          </Button>
        </span>
      </FormFooter>
    </FormSection>
  );
}

/** 页面自己的「发布范围」对话框:确认 resolve `true`,取消 / Esc resolve `false`。 */
function ScopeDialog({ answer }: { answer: ((ok: boolean) => void) | null }) {
  return (
    <Dialog
      open={answer !== null}
      onClose={() => answer?.(false)}
      title="发布范围"
      size="sm"
      testId="gallery-leave-scope"
      footer={
        <ActionRow>
          <Button variant="outline" type="button" onClick={() => answer?.(false)} testId="gallery-leave-scope-cancel">
            取消
          </Button>
          <Button type="button" onClick={() => answer?.(true)} testId="gallery-leave-scope-confirm">
            发布
          </Button>
        </ActionRow>
      }
    >
      <p className="text-body text-ink-soft">发布给全部成员。</p>
    </Dialog>
  );
}

function jumpStatus(href: string, options?: NavigateOptions): string {
  // 守卫交来的是同源绝对地址;演示里只显示路径部分。
  const origin = window.location.origin;
  const shown = href.startsWith(origin) ? href.slice(origin.length) : href;
  return `已跳转到 ${shown}${options?.replace ? "（替换当前记录）" : ""}`;
}

export function LeaveWithSaveDemo() {
  const [state, setFullState] = useState<DraftState>({
    saved: "十月例会安排",
    draft: "十月例会安排",
    failSave: false,
    publish: false,
    askScope: false,
    noDiscard: false,
    status: "",
  });
  const [answer, setAnswer] = useState<((ok: boolean) => void) | null>(null);
  const setState: Patch = (patch) => setFullState((prev) => ({ ...prev, ...patch }));

  function pickScope(): Promise<boolean> {
    return new Promise((resolve) =>
      setAnswer(() => (ok: boolean) => {
        setAnswer(null);
        resolve(ok);
      }),
    );
  }

  async function save(): Promise<boolean> {
    if (state.askScope && !(await pickScope())) return false;
    // 确认框点保存即收起,进度由页面自己给。
    setState({ status: state.publish ? "发布中…" : "保存中…" });
    await wait(SAVE_DELAY_MS);
    if (state.failSave) {
      setState({ status: "保存失败，请重试" });
      return false;
    }
    setState({ saved: state.draft, status: "已保存" });
    return true;
  }

  return (
    <Demo
      title="离开确认 · 页面登记保存"
      description="改动标题后点「返回列表」或「English」：可放弃、继续编辑或保存后离开。点保存即收起确认框，状态行显示保存进度，失败留在本页。勾选「发布前选范围」时保存先弹出页面自己的对话框，取消即留下。"
      testId="form-leave-save"
    >
      {/* 演示用路由:干净时链接直接「跳转」,脏时 Provider 确认后也经它跳转 —— 都只记一行状态。 */}
      <EasyRouterProvider router={{ navigate: (href, options) => setState({ status: jumpStatus(href, options) }) }}>
        <UnsavedChangesProvider locale="zh-CN" historyGuard={false} testId="gallery-leave-confirm">
          <div className="max-w-md">
            <LeaveForm state={state} setState={setState} save={save} />
          </div>
          <ScopeDialog answer={answer} />
        </UnsavedChangesProvider>
      </EasyRouterProvider>
    </Demo>
  );
}
