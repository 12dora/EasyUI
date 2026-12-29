"use client";

/**
 * 穿梭框(antd `Transfer`)接入 `Field` / antd `Form.Item`,取值 = 右侧已选的 key 数组:
 *
 *   <Form.Item name="members" label="成员">
 *     <FieldTransfer options={people} testId="members" />
 *   </Form.Item>
 *
 * - 面向桌面:两栏并排;md 以下上下堆叠。手机上的多选请用 `EntityPicker mode="multiple"`。
 * - 搜索缺省开启,按名称 / 别名 / 编码 / 拼音 / 首字母匹配(`matchesChineseQuery`),命中段用 `HighlightText` 标出。
 * - testId:根 `testId`,两栏 `${testId}-source` / `${testId}-target`。不是弹层,不进 Esc 层栈。
 * - 无障碍:根是 `role="group"`,`<label for>` 关联不上,向 Field 登记 `labelable: false`,组名经 `aria-labelledby` 取 Field 标签(含读屏「必填」),优先于 `aria-label`。
 */

import { ConfigProvider, Transfer } from "antd";
import { useContext, useId, useLayoutEffect, useMemo, useState, type Ref, type RefObject } from "react";

import { useFieldContext } from "../primitives/field-context";

import { ownedInputMarker, syncTransferSearchAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";
import { HighlightText } from "../primitives/highlight-text";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { useFieldFocusHandle, type FieldFocusHandle } from "./field-focus-handle";
import { FIELD_TRANSFER_LABEL_CATALOG, type FieldTransferLabels } from "./field-adapter-transfer-labels";

/** 一个可选项:`name` 为显示名,拼音 / 别名 / 编码列参与搜索。 */
export interface FieldTransferOption extends ChineseQuerySubject {
  readonly key: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

export interface FieldTransferProps extends AntdFieldOwnProps {
  readonly options: readonly FieldTransferOption[];
  /** 已选 key;`Form.Item` 注入。 */
  readonly value?: readonly string[] | null;
  readonly onChange?: (keys: string[]) => void;
  readonly disabled?: boolean;
  /** 缺省 true。 */
  readonly showSearch?: boolean;
  readonly labels?: Partial<FieldTransferLabels>;
  readonly locale?: UiLocale;
  readonly className?: string;
  readonly "aria-label"?: string;
  /** 焦点句柄(`form.focusField` / `scrollToField({ focus: true })` 聚焦到第一个可用控件)。 */
  readonly ref?: Ref<FieldFocusHandle>;
}

// md 以下上下堆叠,中间按钮横排;md 起恢复并排。
const LAYOUT_CLASS_NAMES = {
  root: "max-md:flex-col max-md:items-stretch",
  section: "max-md:w-full md:flex-1",
  actions: "max-md:flex-row max-md:justify-center",
};

type Direction = "left" | "right";

function stamp(section: HTMLElement | undefined, value: string): void {
  if (section && section.getAttribute("data-test-id") !== value) section.setAttribute("data-test-id", value);
}

/** antd 的 section 节点不收 data 属性:挂载后按顺序补上两栏 testId。 */
function useSectionTestIds(ref: RefObject<HTMLDivElement | null>, testId: string | undefined, sectionClass: string) {
  useLayoutEffect(() => {
    if (!testId || !ref.current) return;
    const sections = ref.current.getElementsByClassName(sectionClass);
    stamp(sections[0] as HTMLElement | undefined, partId(testId, "source") ?? "");
    stamp(sections[1] as HTMLElement | undefined, partId(testId, "target") ?? "");
  }, [ref, testId, sectionClass]);
}

export const FieldTransfer = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldTransfer({ options, value, onChange, disabled, showSearch = true, labels: own, locale, className, testId, ref: handle, ...rest }: FieldTransferProps) {
  const labels = useDefaultLabels(FIELD_TRANSFER_LABEL_CATALOG, own, locale);
  const wired = useAntdFieldProps(rest, { labelable: false, ariaRequired: false });
  const labelId = useFieldContext()?.labelId;
  const { getPrefixCls } = useContext(ConfigProvider.ConfigContext);
  const transferPrefix = getPrefixCls("transfer");
  const bodyMarker = ownedInputMarker(useId());
  const transferClassNames = useMemo(() => ({ ...LAYOUT_CLASS_NAMES, body: bodyMarker }), [bodyMarker]);
  const [queries, setQueries] = useState<Record<Direction, string>>({ left: "", right: "" });
  const ref = useFieldFocusHandle<HTMLDivElement>(handle);
  useSectionTestIds(ref, testId, `${transferPrefix}-section`);
  useLayoutEffect(() => {
    syncTransferSearchAutoComplete(ref.current, bodyMarker, `${transferPrefix}-list-body-search-wrapper`, undefined);
  }, [bodyMarker, showSearch, transferPrefix]);
  const targetKeys = value ?? [];
  const inTarget = new Set(targetKeys);
  return (
    <div
      ref={ref}
      id={typeof rest.id === "string" ? rest.id : wired.id}
      role="group"
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : rest["aria-label"]}
      aria-describedby={wired["aria-describedby"]}
      aria-invalid={wired["aria-invalid"]}
      data-test-id={testId}
      className={className}
    >
      <Transfer<FieldTransferOption>
        dataSource={options as FieldTransferOption[]}
        rowKey={(option) => option.key}
        targetKeys={[...targetKeys]}
        onChange={(next) => onChange?.(next.map(String))}
        disabled={disabled ? true : undefined}
        status={wired.status === "warning" ? "warning" : wired.status === "error" ? "error" : undefined}
        showSearch={showSearch}
        filterOption={(query, option) => matchesChineseQuery(query, option)}
        onSearch={(direction, query) => setQueries((prev) => ({ ...prev, [direction]: query }))}
        render={(option) => <HighlightText text={option.name} query={queries[inTarget.has(option.key) ? "right" : "left"]} subject={option} />}
        titles={[labels.sourceTitle, labels.targetTitle]}
        locale={{ searchPlaceholder: labels.searchPlaceholder, notFoundContent: labels.empty }}
        classNames={transferClassNames}
      />
    </div>
  );
}, "full");
