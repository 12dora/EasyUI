"use client";

/**
 * `Splitter`:可拖动调整尺寸的分栏(antd `Splitter` 的薄适配),用于左右 / 上下两块以上、用户要自己调比例的工作区。
 *
 *   <div className="h-[480px]">
 *     <Splitter
 *       persistKey="orders-split"
 *       panels={[
 *         { key: "list", content: <List />, defaultSize: "30%", min: "20%", max: "50%", collapsible: true },
 *         { key: "detail", content: <Detail /> },
 *       ]}
 *     />
 *   </div>
 *
 * 与 `SplitPane` 不是一个东西:`SplitPane` 是固定比例的版面(侧栏 + 主区、等高、窄屏堆叠),没有拖动;
 * `Splitter` 只管拖动改尺寸,不处理窄屏堆叠与等高 —— 需要响应式版面用 `SplitPane`,需要拖动用本件。
 *
 * - 尺寸:`defaultSize` / `min` / `max` 数字 = px,`"30%"` = 比例;没给 `defaultSize` 的面板平分剩余空间;
 * - `collapsible`:拖到边缘或点分隔条上的箭头折叠(`true` 两侧都可,`{ start, end }` 指定方向);`resizable: false` 锁定该面板;
 * - `persistKey`:尺寸按比例存 localStorage(键为 `persistKey` 原样,宿主按账号 / 页面拼好);存储不可用时静默跳过。折叠状态不存;
 * - 键盘:分隔条是 tab 停靠点(本件补 `tabIndex` 与 `aria-label`;`role="separator"`、`aria-orientation`、`aria-valuenow / min / max` 由 antd 分隔条给出),方向键(左右并排用左右键,上下堆叠用上下键)
 *   每次移动 2%,按住 Shift 移动 10%,Home / End 到最小 / 最大;只改分隔条两侧的两块面板,受它们的 `min` / `max` 精确限制
 *   (上下限重合即锁定),与拖动走同一组回调与持久化(`onResize` / `onResizeEnd`)。
 *   分隔条上的折叠按钮仍可聚焦,Enter / 空格折叠或展开;
 * - 当前尺寸关联 `persistKey` 与面板 `key` 的有序列表:换了键或面板集合就回到新一套的存储值 / 默认尺寸,不沿用上一套;
 *   存储里连同面板 `key` 一起记,面板换了或换了顺序就不套用。尺寸始终受控,换一套尺寸不重挂载面板内容
 *   (antd 按位置认面板:在末尾增删面板不影响前面的面板;在前面插入会让后面的面板重挂);
 * - 容器高度:本件撑满父级(`h-full w-full`),父级必须给出确定高度(`className` 只加边距等附加样式,不要再设高度);
 * - 分隔线与手柄用发丝线色,悬停 / 拖动 / 键盘聚焦用操作色(`!` 工具类,`layer={false}` 下也压得过 antd 的无层样式);`layout` 缺省 `"horizontal"`(左右并排),`"vertical"` 为上下堆叠。
 */

import { Splitter as AntdSplitter } from "antd";
import { useLayoutEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { useElementSize } from "../primitives/use-element-size";
import { resizeByKey, separatorsOf } from "./splitter-keyboard";
import { SPLITTER_LABEL_CATALOG, type SplitterLabels } from "./splitter-labels";
import { usePersistedSizes, type PanelSize } from "./splitter-persist";
import { fillPercents } from "./splitter-sizes";

type AntdPanelProps = ComponentProps<typeof AntdSplitter.Panel>;

export interface SplitterPanel {
  /** 稳定标识:React key 与子部件 testId(`${testId}-panel-${key}`)。 */
  key: string;
  content: ReactNode;
  defaultSize?: AntdPanelProps["defaultSize"];
  min?: AntdPanelProps["min"];
  max?: AntdPanelProps["max"];
  collapsible?: AntdPanelProps["collapsible"];
  /** 缺省 true;false 时该面板两侧的分隔条不可拖。 */
  resizable?: boolean;
}

export interface SplitterProps {
  panels: SplitterPanel[];
  /** `"horizontal"` 左右并排(缺省);`"vertical"` 上下堆叠。 */
  layout?: "horizontal" | "vertical";
  /** localStorage 键;给了才持久化尺寸。 */
  persistKey?: string;
  /** 拖动过程中,参数为各面板 px 尺寸。 */
  onResize?: (sizes: number[]) => void;
  /** 拖动结束或折叠 / 展开后。 */
  onResizeEnd?: (sizes: number[]) => void;
  /** 折叠 / 展开后:各面板是否已折叠,及 px 尺寸。 */
  onCollapse?: (collapsed: boolean[], sizes: number[]) => void;
  /** → 根 `data-test-id`;各面板 `${testId}-panel-${key}`。 */
  testId?: string;
  className?: string;
  /** 缺省取 `SPLITTER_LABEL_CATALOG`(分隔条的可访问名称),逐键覆盖。 */
  labels?: Partial<SplitterLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

/**
 * 分隔线与手柄:antd 的全高分隔线画在 dragger 的 `::before`、短手柄画在 `::after`。
 * 用 `!` 工具类:antd 无层注入(`layer={false}`)时它的规则不在任何层里,普通工具类压不过。
 * 锁定的分隔条悬停不变色;键盘聚焦时描边 + 操作色。
 */
const HANDLE_CLASSES = {
  dragger: {
    default:
      "before:bg-hairline! after:bg-hairline-strong! hover:not-aria-disabled:before:bg-action! hover:not-aria-disabled:after:bg-action! " +
      "outline-none focus-visible:before:bg-action! focus-visible:after:bg-action! focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]",
    active: "before:bg-action! after:bg-action!",
  },
} as const;

type ResizeHandlers = Pick<SplitterProps, "onResize" | "onResizeEnd">;

/**
 * 分隔条成为 tab 停靠点并带名称(锁定的不进 tab 序);antd 不渲染这些属性。
 * antd 内部量到容器尺寸 / 面板折叠后才改 `aria-disabled`,本组件不会因此重渲,所以再观察一次该属性与分隔条的增减。
 */
function useFocusableSeparators(root: { readonly current: HTMLElement | null }, name: string): void {
  useLayoutEffect(() => {
    const holder = root.current;
    if (!holder) return undefined;
    // 每次从外层容器现取分栏根(不缓存节点)。
    const apply = () => {
      const splitter = holder.firstElementChild;
      if (!splitter) return;
      for (const separator of separatorsOf(splitter)) {
        separator.tabIndex = separator.getAttribute("aria-disabled") === "true" ? -1 : 0;
        separator.setAttribute("aria-label", name);
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(holder, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-disabled"] });
    return () => observer.disconnect();
  }, [root, name]);
}

/**
 * 键盘调整(事件从分隔条冒泡到根上统一接,根本身不是可聚焦控件):算出新尺寸后走与指针拖动相同的 `onResize` / `onResizeEnd`;
 * 处理了的按键不再冒泡(嵌套分栏只动最内层);到了边界 / 锁定的分隔条上按键照常冒泡。
 */
function resizeFromKey(event: KeyboardEvent<HTMLElement>, panels: readonly SplitterPanel[], vertical: boolean, handlers: Required<ResizeHandlers>): void {
  const separator = event.target;
  if (!(separator instanceof HTMLElement) || separator.getAttribute("role") !== "separator") return;
  const sizes = resizeByKey({ separator, key: event.key, large: event.shiftKey, limits: panels, vertical });
  if (!sizes) return;
  event.preventDefault();
  event.stopPropagation();
  handlers.onResize(sizes);
  handlers.onResizeEnd(sizes);
}

/**
 * 没调整过也没存过时的受控尺寸:有面板声明了 `defaultSize` 就照声明(其余由 antd 分剩余空间);一个都没声明时按上下限平分。
 * 始终给出受控值:换了键或面板集合后 antd 不会退回它内部记着的上一套拖动尺寸。
 */
function fallbackSizes(panels: readonly SplitterPanel[], total: number): PanelSize[] {
  if (panels.some((panel) => panel.defaultSize !== undefined)) return panels.map((panel) => panel.defaultSize);
  return fillPercents(panels, total).map((value) => `${value}%`);
}

function useFallbackSizes(panels: readonly SplitterPanel[], root: RefObject<HTMLDivElement | null>, vertical: boolean): PanelSize[] {
  // 只有一个面板都没声明 `defaultSize`、又有 px 上下限时才用得到容器尺寸。
  const declared = panels.some((panel) => panel.defaultSize !== undefined);
  const pxLimits = panels.some((panel) => typeof panel.min === "number" || typeof panel.max === "number");
  const size = useElementSize(root, { enabled: !declared && pxLimits });
  return fallbackSizes(panels, vertical ? size.height : size.width);
}

export function Splitter({ panels, layout = "horizontal", persistKey, onResize, onResizeEnd, onCollapse, testId, className, labels: ownLabels, locale }: SplitterProps) {
  const labels = useDefaultLabels(SPLITTER_LABEL_CATALOG, ownLabels, locale);
  const root = useRef<HTMLDivElement>(null);
  const vertical = layout === "vertical";
  const fallback = useFallbackSizes(panels, root, vertical);
  const persisted = usePersistedSizes(persistKey, panels.map((panel) => panel.key), fallback);
  useFocusableSeparators(root, labels.resize);
  const handlers: Required<ResizeHandlers> = {
    onResize: (sizes) => {
      persisted.onResize(sizes);
      onResize?.(sizes);
    },
    onResizeEnd: (sizes) => {
      persisted.onResizeEnd(sizes);
      onResizeEnd?.(sizes);
    },
  };
  return (
    <div ref={root} data-part="splitter" data-test-id={testId} className={`h-full w-full${className ? ` ${className}` : ""}`} onKeyDown={(event) => resizeFromKey(event, panels, vertical, handlers)}>
      <AntdSplitter orientation={layout} classNames={HANDLE_CLASSES} onResize={handlers.onResize} onResizeEnd={handlers.onResizeEnd} onCollapse={onCollapse}>
        {panels.map((panel, index) => (
          <AntdSplitter.Panel
            key={panel.key}
            size={persisted.sizes[index]}
            min={panel.min}
            max={panel.max}
            collapsible={panel.collapsible}
            resizable={panel.resizable}
          >
            <div data-part="splitter-panel" data-test-id={testId ? `${testId}-panel-${panel.key}` : undefined} className="h-full min-h-0">
              {panel.content}
            </div>
          </AntdSplitter.Panel>
        ))}
      </AntdSplitter>
    </div>
  );
}
