// @vitest-environment happy-dom
/**
 * 缺省文案的语言:不给 `locale` 仍是英文(0.7.0 之前的行为,不能悄悄改掉宿主的界面);
 * 给了 `locale` 就以对应语言为底,宿主 `labels` 逐键压过。
 */
import { act, type ReactNode } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖,不构成运行时的层级反向引用)。
import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import {
  DEFAULT_UNSAVED_CHANGES_LABELS,
  DEFAULT_UNSAVED_CHANGES_LABELS_ZH,
  UNSAVED_CHANGES_LABEL_CATALOG,
  UnsavedChangesProvider,
  useLeaveConfirmation,
  useUnsavedChanges,
  type LeaveConfirmation,
  type UnsavedChangesProviderProps,
} from "./unsaved-changes";
import { drainHistoryGuard } from "./unsaved-changes-history-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let gate: LeaveConfirmation | null = null;

beforeEach(() => {
  installReducedMotion(true);
  gate = null;
});

// 脏 Provider 卸载后守卫还有两段延迟计时,等它们在 window 还在时走完,别落到测试环境拆除之后。
afterAll(drainHistoryGuard);

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Dirty() {
  useUnsavedChanges(true);
  gate = useLeaveConfirmation();
  return null;
}

function tree(props: Omit<UnsavedChangesProviderProps, "children">): ReactNode {
  return (
    <UnsavedChangesProvider testId="unsaved-changes" {...props}>
      <Dirty />
    </UnsavedChangesProvider>
  );
}

async function openDialog(): Promise<void> {
  await act(async () => {
    void (gate as LeaveConfirmation).confirmLeave();
  });
}

function textOf(testId: string): string {
  return document.body.querySelector(`[data-test-id='${testId}']`)?.textContent ?? "";
}

describe("UnsavedChangesProvider 缺省文案语言", () => {
  it("目录:zh-CN / en 两份,en 即原有的英文缺省", () => {
    expect(UNSAVED_CHANGES_LABEL_CATALOG["zh-CN"]).toBe(DEFAULT_UNSAVED_CHANGES_LABELS_ZH);
    expect(UNSAVED_CHANGES_LABEL_CATALOG.en).toBe(DEFAULT_UNSAVED_CHANGES_LABELS);
    expect(Object.keys(DEFAULT_UNSAVED_CHANGES_LABELS_ZH).sort()).toEqual(Object.keys(DEFAULT_UNSAVED_CHANGES_LABELS).sort());
  });

  it("不给 labels 也不给 locale:英文缺省", async () => {
    view = await mount(tree({}));
    await openDialog();
    expect(textOf("unsaved-changes-stay")).toBe(DEFAULT_UNSAVED_CHANGES_LABELS.stay);
    expect(textOf("unsaved-changes-leave")).toBe(DEFAULT_UNSAVED_CHANGES_LABELS.leave);
  });

  it("locale=zh-CN:中文缺省", async () => {
    view = await mount(tree({ locale: "zh-CN" }));
    await openDialog();
    expect(textOf("unsaved-changes-stay")).toBe(DEFAULT_UNSAVED_CHANGES_LABELS_ZH.stay);
    expect(textOf("unsaved-changes-description")).toBe(DEFAULT_UNSAVED_CHANGES_LABELS_ZH.description);
  });

  it("宿主 labels 只覆盖给出的键,其余取 locale 缺省", async () => {
    view = await mount(tree({ locale: "zh-CN", labels: { leave: "仍然离开" } }));
    await openDialog();
    expect(textOf("unsaved-changes-leave")).toBe("仍然离开");
    expect(textOf("unsaved-changes-stay")).toBe(DEFAULT_UNSAVED_CHANGES_LABELS_ZH.stay);
  });
});
