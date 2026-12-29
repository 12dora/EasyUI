"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import { WORKSPACE_CLASS, WorkspaceOwnerScope, useWorkspaceObserver } from "../shell/workspace";
import { useDefaultLabels } from "../use-default-labels";
import { DESIGNER_WORKSPACE_LABEL_CATALOG, type DesignerWorkspaceLabels } from "./designer-labels";
import { markSiblingsInert } from "./inert-siblings";
import { Portal } from "./portal";

interface DesignerWorkspaceBaseProps {
  /** 顶栏(返回、标题、保存);整宽,不滚动。各模式下都在。 */
  bar: ReactNode;
  /** 顶栏与主体之间的细条插槽(导航进度条、只读提示);库不渲染任何外壳件。 */
  overlay?: ReactNode;
  /** 左栏窄屏版(< 1280px,56px 图标条,通常是「添加」按钮弹出完整组件库)。不给则窄屏仍显示 `palette`。 */
  paletteCompact?: ReactNode;
  /** 打开期间保持可交互的 `body` 子节点选择器,传给 `markSiblingsInert`;缺省 `[data-toaster]`。 */
  keep?: string;
  /** 全屏层的无障碍名;缺省取 `labels.name`(「设计器」)。建议传具体名称,如「表单设计 · 采购申请」。 */
  "aria-label"?: string;
  labels?: Partial<DesignerWorkspaceLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

/** 三栏模式:组件库 | 画布 | 属性。 */
interface DesignerWorkspacePanesProps extends DesignerWorkspaceBaseProps {
  view?: null;
  /** 左栏(组件库);`paletteCompact` 给了时只在 ≥ 1280px 显示。 */
  palette: ReactNode;
  /** 中栏(画布)。 */
  canvas: ReactNode;
  /** 右栏(属性面板)。 */
  inspector: ReactNode;
}

/**
 * 单栏模式:`view` 非 null / undefined 时占满顶栏以下(预览、加载、错误)。三栏若同时给出则保持挂载、叠在单栏之下不可见(inert,不用 display:none)——
 * 预览回来时画布滚动位置、属性分组的展开状态都还在;加载 / 错误时可以不给。
 * `view` 为 null / undefined 即三栏模式:`view={preview ? <Preview /> : null}` 这种写法照常回到三栏。
 */
interface DesignerWorkspaceViewProps extends DesignerWorkspaceBaseProps {
  view: ReactNode;
  palette?: ReactNode;
  canvas?: ReactNode;
  inspector?: ReactNode;
}

export { DESIGNER_WORKSPACE_LABEL_CATALOG, type DesignerWorkspaceLabels } from "./designer-labels";
export type DesignerWorkspaceProps = DesignerWorkspacePanesProps | DesignerWorkspaceViewProps;

/** 模式判别:`view` 有内容 = 单栏;null / undefined / false(`cond && <X />` 不成立)= 三栏。 */
function isSingleView(view: ReactNode): boolean {
  return view != null && view !== false;
}

function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/** 完整字面量,Tailwind 才扫得到;勿改成拼接。 */
const GRID_COMPACT = "grid-cols-[56px_minmax(0,1fr)_320px] xl:grid-cols-[248px_minmax(0,1fr)_360px]";
const GRID_FULL = "grid-cols-[248px_minmax(0,1fr)_320px] xl:grid-cols-[248px_minmax(0,1fr)_360px]";

/** 挂载期间把 `body` 的其余子节点设为 inert;焦点还落在被盖住的外壳里时收进工作区。 */
function useInertShell(ref: RefObject<HTMLElement | null>, keep: string | undefined): void {
  useEffect(() => {
    const host = ref.current;
    if (!host) return undefined;
    const restore = markSiblingsInert(host, { keep });
    const active = document.activeElement;
    if (!active || !host.contains(active)) host.focus({ preventScroll: true });
    return restore;
  }, [ref, keep]);
}

function PalettePane({ palette, paletteCompact, testId }: Pick<DesignerWorkspaceProps, "palette" | "paletteCompact" | "testId">) {
  return (
    <div className="min-h-0 overflow-y-auto border-r border-hairline bg-paper" data-part="designer-workspace-palette" data-test-id={partTestId(testId, "palette")}>
      {paletteCompact === undefined ? (
        palette
      ) : (
        <>
          <div className="hidden xl:block">{palette}</div>
          <div className="xl:hidden">{paletteCompact}</div>
        </>
      )}
    </div>
  );
}

interface PanesProps extends Pick<DesignerWorkspaceProps, "palette" | "paletteCompact" | "canvas" | "inspector" | "testId"> {
  hidden: boolean;
}

/** 隐藏时不用 `display:none`(`hidden` 属性同样是):盒子不在了,有的引擎会把栏内 `scrollTop` 清零。改为叠在单栏之下、不可见不可交互。 */
function Panes({ palette, paletteCompact, canvas, inspector, testId, hidden }: PanesProps) {
  const grid = paletteCompact === undefined ? GRID_FULL : GRID_COMPACT;
  const place = hidden ? "invisible pointer-events-none absolute inset-0" : "h-full";
  return (
    <div
      inert={hidden || undefined}
      aria-hidden={hidden || undefined}
      className={`grid ${place} min-h-0 grid-rows-[minmax(0,1fr)] bg-paper-deep ${grid}`}
      data-part="designer-workspace-panes"
      data-test-id={partTestId(testId, "panes")}
    >
      <PalettePane palette={palette} paletteCompact={paletteCompact} testId={testId} />
      <div className="relative min-h-0 overflow-y-auto" data-part="designer-workspace-canvas" data-test-id={partTestId(testId, "canvas")}>
        {canvas}
      </div>
      <div className="flex min-h-0 flex-col overflow-y-auto border-l border-hairline bg-paper" data-part="designer-workspace-inspector" data-test-id={partTestId(testId, "inspector")}>
        {inspector}
      </div>
    </div>
  );
}

function hasPanes({ palette, canvas, inspector }: Pick<DesignerWorkspaceProps, "palette" | "canvas" | "inspector">): boolean {
  return palette !== undefined || canvas !== undefined || inspector !== undefined;
}

/**
 * 设计器类全屏工作区的外壳:顶栏 + 可选细条 + 主体。主体两种模式:
 * 三栏(组件库 | 画布 | 属性,各自滚动),或 `view` 非 null / undefined 时的单栏(预览 / 加载 / 错误)。
 * 宿主切换模式只换 `view`(null / undefined 即回三栏),不再自己维护一套外壳。三栏模式下三栏都没给时主体不渲染空栅格。
 *
 * - 经 `Portal` 挂到 `body`,`fixed inset-0`,盖住外壳顶栏与侧栏;仍在原 React 树里(离开守卫、providers 照常)。
 * - 根节点是工作区容器(`easy-workspace`):层内 `ws-*` 变体按全屏层宽度生效;打开期间它是 `useWorkspaceWidth` 的所有者,
 *   关闭后交还给底下的外壳。层内再挂的 AppShell / 外框不另行登记。
 * - 是模态层:`role="dialog"` + `aria-modal`,名称取 `aria-label`(缺省文案目录的「设计器」)。
 * - 挂载期间外壳设为 inert(`markSiblingsInert`,`keep` 默认留着提示条),卸载时只还原自己设的;
 *   之后再挂到 `body` 的对话框、下拉不受影响,层重挂(切换版本等)时也不会被新层冻住;打开期间外壳节点被替换会补上 inert。
 * - Esc 不关闭工作区(未保存的设计稿不该被一个键丢掉);离开走顶栏里宿主自己的返回按钮。
 * - 栅格:窄屏 `56px | 1fr | 320px`,≥ 1280px `248px | 1fr | 360px`;不给 `paletteCompact` 时左栏两档都是 248px。
 *
 * 字段类型、目录、画布拖放、校验、保存都留在宿主:库只给栅格、模式切换、inert 与滚动。
 * testId:`-overlay` / `-body`(三栏与单栏共用的主体)/ `-panes` / `-palette` / `-canvas` / `-inspector` / `-view`。
 */
export function DesignerWorkspace(props: DesignerWorkspaceProps) {
  return (
    <Portal>
      <DesignerLayer {...props} />
    </Portal>
  );
}

/** 全屏层本体:只在 Portal 真正挂上后渲染,工作区登记与 inert 拿到的都是已挂载的节点。 */
function DesignerLayer(props: DesignerWorkspaceProps) {
  const { bar, overlay, view, keep, labels, locale, testId, className } = props;
  const text = useDefaultLabels(DESIGNER_WORKSPACE_LABEL_CATALOG, labels, locale);
  const ref = useRef<HTMLDivElement | null>(null);
  useWorkspaceObserver(ref, { layer: true });
  useInertShell(ref, keep);
  const single = isSingleView(view);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={props["aria-label"] ?? text.name}
      tabIndex={-1}
      className={`${WORKSPACE_CLASS} fixed inset-0 z-40 flex flex-col bg-paper-soft outline-none ${className ?? ""}`.trim()}
      data-part="designer-workspace"
      data-mode={single ? "view" : "panes"}
      data-test-id={testId}
    >
      <WorkspaceOwnerScope>
        {bar}
        {overlay === undefined ? null : (
          <div className="relative" data-part="designer-workspace-overlay" data-test-id={partTestId(testId, "overlay")}>
            {overlay}
          </div>
        )}
        {!hasPanes(props) && !single ? null : (
          <div className="relative min-h-0 flex-1" data-part="designer-workspace-body" data-test-id={partTestId(testId, "body")}>
            {!hasPanes(props) ? null : (
              <Panes palette={props.palette} paletteCompact={props.paletteCompact} canvas={props.canvas} inspector={props.inspector} testId={testId} hidden={single} />
            )}
            {single ? (
              <div className="relative h-full overflow-y-auto bg-paper-deep" data-part="designer-workspace-view" data-test-id={partTestId(testId, "view")}>
                {view}
              </div>
            ) : null}
          </div>
        )}
      </WorkspaceOwnerScope>
    </div>
  );
}
