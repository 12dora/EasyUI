"use client";

/**
 * 叠放字段(`FieldStack`):表格单元格(或紧凑设置行)里上下叠放两个小设置 / 两行只读值,每行「标签 | 控件或文字 | 单位」。
 *
 *   <FieldStack aria-label="用量上限" testId="usage-caps">
 *     <FieldStackRow label="5 小时" unit="%">
 *       <FormField name="cap5h"><FieldInputNumber min={1} max={100} aria-label="5 小时用量上限" /></FormField>
 *     </FieldStackRow>
 *     <FieldStackRow label="每周" unit="%">
 *       <FormField name="capWeek"><FieldInputNumber min={1} max={100} aria-label="每周用量上限" /></FormField>
 *     </FieldStackRow>
 *   </FieldStack>
 *
 * - 每行恰好半高(16px = md 32 的一半,`CONTROL.height2XS`),行距 0:两行合计 = 一个 md 控件高,所在表格行与只放一个 md 控件的行同高。
 * - 栅格三列,所有行共用列宽(子栅格):标签列按最长标签,单位列按最宽单位,控件 / 文字占中间。
 * - 区内控件尺寸 = `2xs`(`SizedControls`:EasyUI 控件经 ControlSizeProvider,antd 经尺寸桥),宿主不必逐个传 `size`。
 *   原生半高:原生 `Input` / `Select`、`FieldInput`、`FieldInputNumber`(无增减按钮);其余控件按 sm(24px)渲染,会撑高该行 —— 不要放进来。
 * - 行标签与控件关联:控件直接放在行里,或包一层没有 `label` 的 `Field` / `FormField`,行标签都是控件的 `<label for>`
 *   (不可被关联的分组控件改走 `aria-labelledby`)。
 * - 区内 Field / FormField 的标签只给读屏、错误改为浮出式(控件红框,悬停 / 聚焦时浮出原文,读屏经 aria-describedby 读到):
 *   错误不新增一行,半高节奏不变。区内不重开表单栅格(不留标签带、不取跨度)。
 * - 只读文字行:子节点是纯文字(字符串 / 数字)时同一半高行、同号文字(micro 12/14)。
 * - 仅桌面细指针是半高;粗指针(触屏)下行与控件回到 sm(24px),触屏字号 16px 规则不变。
 */

import { Fragment, isValidElement, useCallback, useId, useMemo, useState, type ReactNode } from "react";

import { SizedControls } from "./control-size-bridge";
import { FieldControlProvider, FieldErrorDisplayProvider, FieldLabelPlacementProvider, type FieldClaimOptions, type FieldControlContextValue } from "./field-context";
import { FieldStackRowProvider, type FieldStackRowContextValue } from "./field-stack-context";
import { LabelElement } from "./field-views";
import { FormGridScope } from "./form-grid-frame";
import { partId } from "./test-id";

export interface FieldStackProps {
  /** 行(`FieldStackRow`),通常两行。 */
  children: ReactNode;
  /** 整组的读屏名(如列名「用量上限」);根节点是 `role="group"`。 */
  "aria-label"?: string;
  /** 根节点 `data-test-id`。 */
  testId?: string;
  className?: string;
}

export interface FieldStackRowProps {
  /** 行标签(短:2–4 个字),所有行的标签同列对齐。 */
  label: ReactNode;
  /** 控件(原生 `Input`、`FieldInput`、`FieldInputNumber`,或包着它们的无标签 `Field` / `FormField`),或只读文字。 */
  children: ReactNode;
  /** 控件后的单位(「%」「次」),同列对齐。 */
  unit?: ReactNode;
  /** 行 `data-test-id`;标签 `${testId}-label`,单位 `${testId}-unit`。 */
  testId?: string;
}

/** 半高行:细指针 16px,粗指针回到 sm 24px;子栅格共用父级三列。完整字面量,Tailwind 才扫得到。 */
const ROW_CLASS = "col-span-full grid h-4 grid-cols-subgrid items-center pointer-coarse:h-6";
const LABEL_CLASS = "min-w-0 truncate pe-1.5 text-micro text-ink-soft";
const VALUE_TEXT_CLASS = "min-w-0 truncate text-micro text-ink";
/** 值格:单列栅格,控件铺满、文字截断。 */
const VALUE_CLASS = "grid min-w-0 grid-cols-[minmax(0,1fr)] items-center";
const UNIT_CLASS = "whitespace-nowrap ps-1 text-micro text-ink-soft";

/** 叠放字段的容器:三列栅格(标签 | 控件 | 单位),行距 0,区内控件 2xs、标签只给读屏、错误浮出。 */
export function FieldStack({ children, "aria-label": ariaLabel, testId, className = "" }: FieldStackProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] gap-0 ${className}`.trim()}
      data-part="field-stack"
      data-size="2xs"
      data-test-id={testId}
    >
      <SizedControls size="2xs">
        <FieldLabelPlacementProvider value="hidden">
          <FieldErrorDisplayProvider value="tooltip">
            <FormGridScope value={false}>{children}</FormGridScope>
          </FieldErrorDisplayProvider>
        </FieldLabelPlacementProvider>
      </SizedControls>
    </div>
  );
}

interface RowClaim {
  id: string;
  labelable: boolean;
}

/** 行内控件登记的实际 id(先登记的生效,卸载后下一个顶上),行标签据此指向控件。 */
function useRowClaims() {
  const [claims, setClaims] = useState<readonly RowClaim[]>([]);
  const claim = useCallback((id: string, options?: FieldClaimOptions) => {
    const entry: RowClaim = { id, labelable: options?.labelable !== false };
    setClaims((current) => [...current, entry]);
    return () => setClaims((current) => current.filter((item) => item !== entry));
  }, []);
  return { claimed: claims[0] ?? null, claim };
}

/** 只读文字:字符串 / 数字 / 空值 / 布尔,以及只由它们组成的数组与 Fragment(`{pct}% · {reset}` 是数组);空行同样按文字行(标签不指向任何控件)。 */
const TEXT_TYPES = new Set(["undefined", "boolean", "string", "number"]);

function isText(node: ReactNode): boolean {
  if (node === null || TEXT_TYPES.has(typeof node)) return true;
  if (Array.isArray(node)) return node.every((item: ReactNode) => isText(item));
  return isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment && isText(node.props.children);
}

/** 行内连线:直接放的控件读 FieldControlContext;包在 Field / FormField 里的控件经行上下文报 id。 */
function useRowWiring(children: ReactNode) {
  const baseId = useId();
  const controlId = `${baseId}-control`;
  const labelId = `${baseId}-label`;
  const { claimed, claim } = useRowClaims();
  const row = useMemo<FieldStackRowContextValue>(() => ({ labelId, claim }), [labelId, claim]);
  const control = useMemo<FieldControlContextValue>(() => ({ id: controlId, labelId, invalid: false, required: false, claim }), [controlId, labelId, claim]);
  const text = isText(children);
  // 首帧(登记前)按直接放的控件指向预期 id;只读文字没有可关联的目标,画成纯文字。
  const labelFor = claimed ? claimed.id : text ? undefined : controlId;
  const plain = claimed ? !claimed.labelable : text;
  return { row, control, labelId, labelFor, plain, text };
}

/** 叠放字段的一行:标签 | 控件或只读文字 | 单位,恰好半高。 */
export function FieldStackRow({ label, children, unit, testId }: FieldStackRowProps) {
  const wiring = useRowWiring(children);
  return (
    <div className={ROW_CLASS} data-part="field-stack-row" data-test-id={testId}>
      <LabelElement labelFor={wiring.labelFor} plain={wiring.plain} id={wiring.labelId} className={LABEL_CLASS} title={typeof label === "string" ? label : undefined}>
        <span data-test-id={partId(testId, "label")}>{label}</span>
      </LabelElement>
      <div className={VALUE_CLASS} data-part="field-stack-value">
        {wiring.text ? (
          <span className={VALUE_TEXT_CLASS}>{children}</span>
        ) : (
          <FieldStackRowProvider value={wiring.row}>
            <FieldControlProvider value={wiring.control}>{children}</FieldControlProvider>
          </FieldStackRowProvider>
        )}
      </div>
      {unit === undefined ? <span aria-hidden="true" /> : <span className={UNIT_CLASS} data-test-id={partId(testId, "unit")}>{unit}</span>}
    </div>
  );
}
