"use client";

import type { SelectProps } from "antd";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { EntityPickerItem, EntityPickerLabels } from "./entity-picker";
import { selectLabelText } from "./select-label-text";

type LabelRender = NonNullable<SelectProps["labelRender"]>;

/** 解析名字用到的宿主 props;`value` / `valueLabel` 只在单选时给。 */
export interface LabelProps<T extends EntityPickerItem> {
  getLabel(item: T): string;
  multiple?: boolean;
  value?: string | null;
  valueLabel?: string;
}

/** 已选值的名字来源。 */
export interface LabelSources<T extends EntityPickerItem> {
  props: LabelProps<T>;
  registry: ReadonlyMap<string, T>;
  /** 本次以自由文本提交过的值(allowText)。 */
  typed: ReadonlySet<string>;
  /** `resolveLabels` 取回的记录。 */
  resolved: ReadonlyMap<string, T>;
}

function safeName<T extends EntityPickerItem>(item: T | undefined, getLabel: (item: T) => string): string | null {
  if (!item) return null;
  try {
    const label = getLabel(item);
    return typeof label === "string" ? label : null;
  } catch {
    return null;
  }
}

/** 能给出的名字;解析不出时 null。 */
function resolvedName<T extends EntityPickerItem>({ props, registry, typed, resolved }: LabelSources<T>, id: string, label: ReactNode): ReactNode {
  const name = safeName(registry.get(id) ?? resolved.get(id), props.getLabel);
  if (name !== null) return name;
  if (!props.multiple && props.valueLabel && id === props.value) return props.valueLabel;
  if (typed.has(id)) return id;
  // rc-select 找不到选项时 label 回落为 value 本身:那不是名字。
  return label !== undefined && label !== null && label !== id ? label : null;
}

/**
 * 已选值显示的文字:已知记录 / resolveLabels 结果 → valueLabel(单选)→ 自由文本 → rc-select 缓存的名字;
 * 仍解析不出:有请求在途显示 `labels.loading`,请求都结束后显示 `labels.unknown`。绝不显示原始 id。
 *
 * 一律回纯文本(`selectLabelText`,原因见那里);两种状态的外观由根节点 `data-label-state`(见 `labelStateOf`)承担。
 */
export function labelRenderOf<T extends EntityPickerItem>(sources: LabelSources<T>, labels: EntityPickerLabels, pending: boolean) {
  const render: LabelRender = ({ value, label }) =>
    selectLabelText(resolvedName(sources, String(value), label), pending ? labels.loading : labels.unknown);
  return render;
}

/** 已选值里有解析不出名字的:请求在途 `pending`,都结束后 `unknown`;全都有名字时 undefined。 */
export type EntityLabelState = "pending" | "unknown";

export function labelStateOf<T extends EntityPickerItem>(sources: LabelSources<T>, ids: readonly string[], pending: boolean): EntityLabelState | undefined {
  if (missingIds(sources, ids).length === 0) return undefined;
  return pending ? "pending" : "unknown";
}

/** 还缺名字的已选 id。 */
export function missingIds<T extends EntityPickerItem>(sources: LabelSources<T>, ids: readonly string[]): string[] {
  return ids.filter((id) => resolvedName(sources, id, null) === null);
}

export type ResolveLabels<T> = (ids: readonly string[], signal: AbortSignal) => Promise<readonly T[]>;

/** 按 id 补取名字:每个 id 只问一次;请求在途时 `pending` 为 true。 */
export function useLabelResolver<T extends EntityPickerItem>(resolve: ResolveLabels<T> | undefined, missing: readonly string[]) {
  const [resolved, setResolved] = useState<ReadonlyMap<string, T>>(() => new Map());
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set());
  const todo = useMemo(() => missing.filter((id) => !asked.has(id)), [asked, missing]);
  const key = todo.join("\u0000");
  // 宿主常传内联函数:取最新的,但不因函数身份变化重发请求。
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;
  const enabled = Boolean(resolve);
  useEffect(() => {
    const run = resolveRef.current;
    if (!run || !key) return;
    const ids = key.split("\u0000");
    const controller = new AbortController();
    const done = (items: readonly T[]) => {
      if (controller.signal.aborted) return;
      setResolved((prev) => new Map([...prev, ...items.map((item) => [item.id, item] as const)]));
      setAsked((prev) => new Set([...prev, ...ids]));
    };
    run(ids, controller.signal).then(done, () => done([]));
    return () => controller.abort();
  }, [key, enabled]);
  return { resolved, pending: enabled && todo.length > 0 };
}
