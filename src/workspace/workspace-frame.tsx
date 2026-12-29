"use client";

import { useCallback, useRef, type CSSProperties, type ReactNode, type Ref } from "react";
import { MotionPolicy, motionDomLevel, useMotionLevel, type MotionLevel } from "../motion-policy";
import { WORKSPACE_CLASS, WorkspaceOwnerScope, useInsideWorkspaceOwner, useWorkspaceObserver } from "../shell/workspace";

/**
 * - `fill`:锁一屏(`h-dvh`、溢出裁切),子树自己安排滚动区 —— 答题、全屏编辑器、大屏。
 * - `print`:按内容自然增高,底色为画布,打印时去掉最小高度与底色 —— 打印预览、证书。
 */
export type WorkspaceFrameKind = "fill" | "print";

export interface WorkspaceFrameProps {
  kind: WorkspaceFrameKind;
  children: ReactNode;
  /**
   * 动效档位。`fill` 省略时沿用外层 MotionPolicy;`print` 省略时为 `"none"`(打印预览不要入场动画)。
   * 显式传入优先。
   */
  motionLevel?: MotionLevel | (string & {});
  testId?: string;
  /** 追加在根节点(`<main>`,嵌套时 `<div>`)上的类名。 */
  className?: string;
  style?: CSSProperties;
  /** 根节点的 ref。 */
  ref?: Ref<HTMLElement>;
}

const KIND_CLASS: Record<WorkspaceFrameKind, string> = {
  fill: "flex h-dvh flex-col overflow-hidden bg-paper",
  print: "min-h-dvh bg-paper-deep print:min-h-0 print:bg-transparent",
};

function assignRef(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

function useFrameMotionLevel(kind: WorkspaceFrameKind, motionLevel: WorkspaceFrameProps["motionLevel"]) {
  const inherited = useMotionLevel();
  const level = motionLevel ?? (kind === "print" ? "none" : undefined);
  return { level, domLevel: motionDomLevel(level ?? inherited) };
}

/**
 * 无外框工作区:没有侧栏 / 顶栏 / 页脚的已认证页面(答题、打印)。
 *
 * 根节点就是 `<main class="easy-workspace">`,并登记为工作区所有者(`useWorkspaceObserver`);
 * 嵌在另一个外壳 / 外框里时根节点改为 `<div>`、不登记(最外层所有者说了算),
 * `useWorkspaceWidth` / `ws-*` 在这里与 AppShell 内同口径。动效档位写在根节点 `data-easy-motion`
 * (MotionPolicy 不加包裹节点)。
 *
 * 不含身份门与 antd:推荐栈为 `EnterpriseShellGate → 宿主身份 / 偏好 → EasyAntdProvider(可按语言拆包)→ WorkspaceFrame`。
 * 同一页面不要并排挂两个顶层外框;嵌在 AppShell / 其它外框里时内层自动降级(见上)。
 */
export function WorkspaceFrame({ kind, children, motionLevel, testId, className, style, ref }: WorkspaceFrameProps) {
  const { level, domLevel } = useFrameMotionLevel(kind, motionLevel);
  const workspaceRef = useRef<HTMLElement | null>(null);
  useWorkspaceObserver(workspaceRef);
  const setMain = useCallback(
    (node: HTMLElement | null) => {
      workspaceRef.current = node;
      assignRef(ref, node);
    },
    [ref],
  );
  // 已在另一个外壳 / 外框之内(预览、陈列):根节点改为 <div>,不出现第二个 <main> 地标,也不登记工作区。
  const Root = useInsideWorkspaceOwner() ? "div" : "main";
  return (
    <MotionPolicy level={level} wrapper={false}>
      <Root
        ref={setMain}
        className={[WORKSPACE_CLASS, KIND_CLASS[kind], className].filter(Boolean).join(" ")}
        style={style}
        data-part="workspace-frame"
        data-kind={kind}
        data-easy-motion={domLevel}
        data-test-id={testId}
      >
        <WorkspaceOwnerScope>{children}</WorkspaceOwnerScope>
      </Root>
    </MotionPolicy>
  );
}
