"use client";

/**
 * `EditableTable` 的编辑器宿主:每一格的编辑器(宿主的 `FormField`)整张表只挂一份,一直挂着。
 *
 * - 编辑器经 portal 渲染进本格自己的容器节点(`EditorSlots.container`);桌面单元格、手机编辑面板只放一个
 *   空的落位(`EditorSlot`),挂上时把容器节点搬进来,卸下时还给上一个落位或藏起来的停放区。
 * - 所以卡片 ↔ 面板、表格 ↔ 卡片(转屏、工作区变宽窄)、行模式进出编辑都只搬 DOM,antd 字段实体不重挂:
 *   值、错误、校验状态原样保留,Form `preserve={false}` 也不会在换位时把行值重置。
 * - 没有落位的编辑器(行模式未编辑的行、手机卡片、手机隐藏列)停在隐藏的停放区里,规则照常注册,整表提交照样校验。
 * - 编辑器在客户端首次渲染里就挂上(portal 先渲染进脱离文档的容器,布局阶段再搬进落位):首个提交里字段就已注册,
 *   宿主挂载时的 `useEffect`(`setFields` / `useServerErrors.setErrors` / `validateFields()`)读得到它们。
 * - 服务端渲染与水合首帧没有 DOM,不挂编辑器:单元格先显示值(`CellValue`),水合后换成编辑器,行高不跳空。
 */

import { ConfigProvider, type FormListFieldData } from "antd";
import { memo, useCallback, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { ContentTextsScope, type ContentTextsReporter } from "../primitives/content-sized";
import { FieldErrorDisplayProvider, FieldLabelPlacementProvider } from "../primitives/field-context";
import type { FitReports } from "./editable-table-fit-measure";
import { cellAnchor } from "./editable-table-model";
import type { EditableColumn, EditableRow } from "./editable-table-types";

/** 各格编辑器的容器节点与落位栈(后挂上的落位优先,卸下后退回前一个)。 */
export class EditorSlots {
  private readonly containers = new Map<string, HTMLDivElement>();
  private readonly owners = new Map<string, HTMLElement[]>();
  private parking: HTMLElement | null = null;

  container(id: string): HTMLDivElement {
    const existing = this.containers.get(id);
    if (existing) return existing;
    const created = document.createElement("div");
    created.className = "min-w-0";
    created.setAttribute("data-part", "editable-editor");
    this.containers.set(id, created);
    this.parking?.appendChild(created);
    return created;
  }

  /** 停放区:没有落位的容器都放这里(隐藏)。 */
  park(element: HTMLElement | null): void {
    this.parking = element;
    if (!element) return;
    for (const [id, container] of this.containers) if (!this.owners.get(id)?.length) element.appendChild(container);
  }

  claim(id: string, slot: HTMLElement): () => void {
    this.owners.set(id, [...(this.owners.get(id) ?? []), slot]);
    slot.appendChild(this.container(id));
    return () => this.release(id, slot);
  }

  private release(id: string, slot: HTMLElement): void {
    const rest = (this.owners.get(id) ?? []).filter((owner) => owner !== slot);
    this.owners.set(id, rest);
    const container = this.containers.get(id);
    const target = rest.at(-1) ?? this.parking;
    if (container && target) target.appendChild(container);
  }

  /** 删掉的行:丢掉它们的容器。 */
  prune(live: ReadonlySet<string>): void {
    for (const [id, container] of this.containers) {
      if (live.has(id)) continue;
      container.remove();
      this.containers.delete(id);
      this.owners.delete(id);
    }
  }
}

interface EditorSlotProps {
  slots: EditorSlots;
  id: string;
  /** 编辑器在 DOM 里但看不见(行模式未编辑的行)。 */
  hidden?: boolean;
  /** 落位的版式(显示格的 32px 行盒);缺省只有 `min-w-0`。 */
  className?: string;
  /** 显示格(`cell: "display"`):表格式外观按 `data-cell-display` 给文字内边距。 */
  display?: boolean;
}

/** 一格编辑器的落位。 */
export function EditorSlot({ slots, id, hidden, className = "min-w-0", display = false }: EditorSlotProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (ref.current ? slots.claim(id, ref.current) : undefined), [slots, id]);
  return <div ref={ref} hidden={hidden} className={className} data-part="editable-slot" data-cell-display={display ? "true" : undefined} />;
}

type Editor = NonNullable<EditableColumn<object>["editor"]>;

interface EditorPortalProps {
  editor: Editor;
  rowKey: number;
  name: number;
  index: number;
  container: HTMLElement;
  /** `fit` 列:格内控件经它把要显示的文字报给表格量列宽。 */
  reporter: ContentTextsReporter | null;
}

/**
 * 编辑器身份 = 行 key + 列 key(`EditorHost` 里的 React key 与容器节点),不看列对象身份:宿主换一份同 key 的列,
 * 这里只拿新的 `editor` 闭包重渲染,字段与输入框原地不动。只在闭包或本行位置(name / index)变化时重调;字段自身随 antd 订阅更新。
 */
const EditorPortal = memo(function EditorPortal({ editor, rowKey, name, index, container, reporter }: EditorPortalProps) {
  const field: FormListFieldData = { name, key: rowKey };
  // 回报口一直包着(没有 `fit` 时为 null):宿主切换 `fit` 时编辑器不重挂。
  return createPortal(<ContentTextsScope value={reporter}>{editor(field, index) as ReactNode}</ContentTextsScope>, container);
});

const noSubscribe = () => () => undefined;

/** 能挂编辑器(有 DOM):客户端首次渲染即为 true;服务端渲染与水合首帧为 false。 */
export function useEditorsReady(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

export interface EditorHostProps<T extends object> {
  slots: EditorSlots;
  rows: readonly EditableRow[];
  columns: ReadonlyArray<EditableColumn<T>>;
  /** 手机卡片形态:编辑器只在编辑面板里出现,标签照常显示;桌面单元格里标签只给读屏。 */
  cards: boolean;
  /** `useEditorsReady()`:为 false 时不挂编辑器(单元格显示值)。 */
  mounted: boolean;
  /** `fit` 列控件的回报口(`useEditableSizing`);没有 `fit` 列时为 `null`。 */
  reports?: FitReports | null;
  /** `fit` 列的 key。 */
  fitKeys?: ReadonlySet<string>;
  /**
   * 格内 antd 控件的外观:`"borderless"` = 表格式编辑(手机编辑面板里照常有边框);`"outlined"` = 缺省外观的表格嵌在表格式表格的格里,
   * 把外层的无边框还原;`null` = 跟随上层。
   */
  controlVariant?: "borderless" | "outlined" | null;
}

/**
 * 格内控件外观:antd `ConfigProvider variant`(Input / InputNumber / Select / DatePicker 都读它)。不带 `theme`(不另起一份 cssVar)。
 * 这一层一直挂着,外观 / 卡片形态变了只改 `variant`,编辑器不重挂。
 */
function ControlVariantScope({ variant, cards, children }: { variant: "borderless" | "outlined" | null; cards: boolean; children: ReactNode }) {
  const resolved = variant === "borderless" && cards ? undefined : (variant ?? undefined);
  return <ConfigProvider variant={resolved}>{children}</ConfigProvider>;
}

export function EditorHost<T extends object>({ slots, rows, columns, cards, mounted, reports = null, fitKeys, controlVariant = null }: EditorHostProps<T>) {
  // memo 包住的 EditorPortal 丢了泛型,编辑器在这里统一按 object 记录型传下去(编辑器只读 FormField 名字,不读行类型)。
  const editable = columns.flatMap((column) => (column.editor ? [{ key: column.key, editor: column.editor as unknown as Editor }] : []));
  const ids = rows.flatMap((row) => editable.map((column) => cellAnchor(row.key, column.key)));
  const signature = ids.join(",");
  const park = useCallback((element: HTMLDivElement | null) => slots.park(element), [slots]);
  useLayoutEffect(() => {
    if (!mounted) return;
    const live = new Set(signature.split(","));
    slots.prune(live);
    reports?.prune(live);
  }, [slots, reports, signature, mounted]);
  return (
    <>
      <div hidden ref={park} data-part="editable-parking" />
      {mounted ? (
        <FieldLabelPlacementProvider value={cards ? null : "hidden"}>
          {/* 表格形态是紧凑行编辑区:格内校验错误 / 提示浮出,不撑高行;卡片 / 编辑面板里标签可见,照常写在控件下方。 */}
          <FieldErrorDisplayProvider value={cards ? null : "tooltip"}>
            <ControlVariantScope variant={controlVariant} cards={cards}>
              {rows.flatMap((row) =>
                editable.map((column) => {
                  const id = cellAnchor(row.key, column.key);
                  const reporter = reports && fitKeys?.has(column.key) ? reports.reporter(id) : null;
                  return <EditorPortal key={id} editor={column.editor} rowKey={row.key} name={row.name} index={row.index} container={slots.container(id)} reporter={reporter} />;
                }),
              )}
            </ControlVariantScope>
          </FieldErrorDisplayProvider>
        </FieldLabelPlacementProvider>
      ) : null}
    </>
  );
}
