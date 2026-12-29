"use client";

/**
 * 一个标签、多个控件:`FormFieldGroup` 里的每个 `FormField` 各绑各的字段名(各自取值 / 规则 / 校验),
 * 但不再各画一套标签与错误 —— 标签、说明、必填星号、错误文字都归整组。
 *
 *   <FormFieldGroup label="地区" help="省份与详细地址">
 *     <FormField name="province" rules={[{ required: true }]}><FieldSelect options={PROVINCES} /></FormField>
 *     <FormField name="street"><FieldInput /></FormField>
 *   </FormFieldGroup>
 *
 * - 成员 `FormField` 只渲染控件本身(`label` / `help` / `hint` 等外观 props 对成员无效,写在组上);各控件的 id 保持各自的字段 id。
 * - 必填星号:显式 `required` 优先,否则任一成员必填即显示。错误文字显示在整组下面(多个成员同时有错时逐条列出);
 *   出错的成员自己带红框与 `aria-invalid`;整组的说明 / 错误只挂在 `role="group"` 的 `aria-describedby` 上(成员不重复挂)。成员的 antd `warningOnly` 提示显示为整组的警告行。
 * - 无障碍:成员外包 `role="group"`,名字取组标签(`aria-labelledby`),没有标签时用 `aria-label`;点标签聚焦到当前第一个成员(它卸载后顺延给下一个)。
 * - 版式:缺省 `compact`(antd `Space.Compact`,相邻控件边框相接,面向 `Field*` 适配件);`compact={false}` 改为带间距的并排换行。
 *   `columns={2|3|4}`:成员等分一行(`min-w-0`,宿主不必再给控件写 `className="w-1/2"`);与 `compact` 可叠加(边框仍相接,各占等宽)。
 * - 错误顺序:多条错误按成员在文档里的先后列出 —— 成员卸载再挂载(条件渲染)后也不变(顺序取自成员锚点的 DOM 位置,不是上报先后)。
 */

import { Space } from "antd";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Field, type FieldProps } from "../primitives/field";
import { partId } from "../primitives/test-id";
import { FieldControlProvider, useFieldContext, type FieldControlContextValue } from "../primitives/field-context";

/** 一个成员上报给整组的状态。 */
export interface FormFieldMemberState {
  error: ReactNode | undefined;
  /** antd `warningOnly` 规则的第一条提示。 */
  warning: ReactNode | undefined;
  required: boolean;
  /** 成员在文档里的锚点(隐藏的空 span):整组据此按 DOM 位置排序,而不是按上报先后。 */
  anchor: HTMLElement | null;
}

/** 成员 `FormField` 向所在 `FormFieldGroup` 上报 / 撤销状态。 */
export interface FormFieldGroupReporter {
  report(key: string, state: FormFieldMemberState): void;
  remove(key: string): void;
}

const FormFieldGroupContext = createContext<FormFieldGroupReporter | null>(null);

/** 当前所在的 `FormFieldGroup`;不在组内为 null(`FormField` 据此决定画完整外观还是只画控件)。 */
export function useFormFieldGroup(): FormFieldGroupReporter | null {
  return useContext(FormFieldGroupContext);
}

type MemberMap = ReadonlyMap<string, FormFieldMemberState>;

interface IndexedMember {
  /** 在 Map 里的插入下标(上报先后),并列时的兜底。 */
  index: number;
  state: FormFieldMemberState;
}

/**
 * 成员的文档顺序(全序):锚点都在 DOM 里的按 `compareDocumentPosition` 排;没挂上(null / 已脱离文档)的排最后,
 * 彼此及同一锚点按上报先后(`index`),保证比较函数传递、结果确定。
 */
function byDocumentOrder(a: IndexedMember, b: IndexedMember): number {
  const anchorA = a.state.anchor;
  const anchorB = b.state.anchor;
  const connectedA = Boolean(anchorA?.isConnected);
  const connectedB = Boolean(anchorB?.isConnected);
  if (connectedA !== connectedB) return connectedA ? -1 : 1;
  if (!anchorA || !anchorB || !connectedA || anchorA === anchorB) return a.index - b.index;
  return anchorA.compareDocumentPosition(anchorB) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

/** 读取时按文档顺序排(不在上报时排:成员 keyed 重排但错误没变时没有上报,顺序只能在读时重算)。 */
function sortedMembers(members: MemberMap): FormFieldMemberState[] {
  return Array.from(members.values(), (state, index) => ({ index, state }))
    .sort(byDocumentOrder)
    .map((member) => member.state);
}

/** 成员状态表(插入序)与稳定的上报接口。 */
function useMembers(): { members: MemberMap; reporter: FormFieldGroupReporter } {
  const [members, setMembers] = useState<MemberMap>(() => new Map());
  const reporter = useMemo<FormFieldGroupReporter>(
    () => ({
      report: (key, state) =>
        setMembers((prev) => {
          const current = prev.get(key);
          if (current && current.error === state.error && current.warning === state.warning && current.required === state.required && current.anchor === state.anchor) return prev;
          return new Map(prev).set(key, state);
        }),
      remove: (key) =>
        setMembers((prev) => {
          if (!prev.has(key)) return prev;
          const next = new Map(prev);
          next.delete(key);
          return next;
        }),
    }),
    [],
  );
  return { members, reporter };
}

/**
 * 按文档顺序排好的成员状态。渲染时 DOM 还是上一次提交的样子(成员 keyed 重排发生在这次提交里),
 * 所以提交后(layout effect)再核对一遍:顺序和渲染时用的不一致就重渲染一次,以 DOM 为准。
 */
function useOrderedMembers(members: MemberMap): FormFieldMemberState[] {
  const [, recheck] = useState(0);
  const ordered = sortedMembers(members);
  useLayoutEffect(() => {
    const actual = sortedMembers(members);
    if (actual.some((state, index) => state !== ordered[index])) recheck((n) => n + 1);
  });
  return ordered;
}

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/** 一条错误原样;多条逐条换行列出。 */
function mergeErrors(errors: ReactNode[]): ReactNode {
  if (errors.length === 0) return undefined;
  if (errors.length === 1) return errors[0];
  return errors.map((error, index) => (
    <span key={index} className="block">
      {error}
    </span>
  ));
}

/**
 * 成员 `FormField` 的外壳:上报状态,并给控件一份「自己的」Field 上下文(出错 / 必填按成员自己)。
 * 说明与错误的 `aria-describedby` 只挂在整组的 `role="group"` 上,成员不再重复挂,避免进入分组时读两遍。
 */
export function FormFieldMember({
  reporter,
  memberKey,
  error,
  warning,
  required,
  id,
  children,
}: {
  reporter: FormFieldGroupReporter;
  memberKey: string;
  error: ReactNode | undefined;
  warning: ReactNode | undefined;
  required: boolean;
  id: string | undefined;
  children: ReactNode;
}) {
  const ambient = useFieldContext();
  const anchorRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    reporter.report(memberKey, { error, warning, required, anchor: anchorRef.current });
  }, [reporter, memberKey, error, warning, required]);
  useEffect(() => () => reporter.remove(memberKey), [reporter, memberKey]);
  const invalid = hasContent(error);
  const value = useMemo<FieldControlContextValue | null>(
    () => (ambient ? { ...ambient, id: id ?? ambient.id, describedBy: undefined, invalid, required } : null),
    [ambient, id, invalid, required],
  );
  return (
    <FieldControlProvider value={value}>
      {children}
      {/* 锚点必须保持 hidden 且不带样式:它只用来量文档位置,不能占版面(grid / flex / Space.Compact 里都不占格)。 */}
      <span hidden aria-hidden="true" ref={anchorRef} data-part="form-field-member-anchor" />
    </FieldControlProvider>
  );
}

export type FormFieldGroupColumns = 2 | 3 | 4;

const GROUP_GRID_CLASS: Record<FormFieldGroupColumns, string> = {
  2: "grid grid-cols-2 items-start gap-2 [&>*]:min-w-0",
  3: "grid grid-cols-3 items-start gap-2 [&>*]:min-w-0",
  4: "grid grid-cols-4 items-start gap-2 [&>*]:min-w-0",
};
/** compact 内是 flex(antd 的边框相接靠它):成员 `flex-1 basis-0` 等宽。 */
const GROUP_COMPACT_EQUAL_CLASS = "[&>*]:min-w-0 [&>*]:flex-1 [&>*]:basis-0";

export interface FormFieldGroupProps extends Omit<FieldProps, "children" | "error" | "htmlFor"> {
  /** 成员 `FormField`(各绑各的 `name`)。 */
  children: ReactNode;
  /** 相邻控件边框相接(antd `Space.Compact`);`false` 为带间距的并排换行。缺省 true。 */
  compact?: boolean;
  /** 成员等分一行的列数(2 / 3 / 4,成员 `min-w-0`);不设为各按控件自己的宽度。与 `compact` 叠加时边框仍相接。 */
  columns?: FormFieldGroupColumns;
  /** 没有 `label` 时整组的读屏名。 */
  "aria-label"?: string;
  /** Field 根为 `data-test-id`;`role="group"` 元素为 `${testId}-group`。 */
  testId?: string;
}

function GroupLayout({ compact, columns, children }: { compact: boolean; columns: FormFieldGroupColumns | undefined; children: ReactNode }) {
  if (compact) return <Space.Compact block className={columns ? GROUP_COMPACT_EQUAL_CLASS : undefined}>{children}</Space.Compact>;
  return <div className={columns ? GROUP_GRID_CLASS[columns] : "flex flex-wrap items-start gap-2"}>{children}</div>;
}

function GroupBody({ compact, columns, ariaLabel, testId, children }: { compact: boolean; columns: FormFieldGroupColumns | undefined; ariaLabel: string | undefined; testId: string | undefined; children: ReactNode }) {
  const field = useFieldContext();
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : field?.labelId}
      aria-describedby={field?.describedBy}
      className="min-w-0"
      data-part="form-field-group"
      data-test-id={partId(testId, "group")}
    >
      <GroupLayout compact={compact} columns={columns}>
        {children}
      </GroupLayout>
    </div>
  );
}

export function FormFieldGroup({ children, compact = true, columns, "aria-label": ariaLabel, required, warning: ownWarning, ...chrome }: FormFieldGroupProps) {
  const { members, reporter } = useMembers();
  const states = useOrderedMembers(members);
  const errors = states.map((state) => state.error).filter(hasContent);
  // 与单个 FormField 一致:成员的 warningOnly 提示进整组的警告通道(有错误时让位给错误)。
  const warning = states.map((state) => state.warning).find(hasContent) ?? ownWarning;
  return (
    <FormFieldGroupContext.Provider value={reporter}>
      <Field {...chrome} warning={warning} required={required ?? states.some((state) => state.required)} error={mergeErrors(errors)}>
        <GroupBody compact={compact} columns={columns} ariaLabel={ariaLabel} testId={chrome.testId}>
          {children}
        </GroupBody>
      </Field>
    </FormFieldGroupContext.Provider>
  );
}
