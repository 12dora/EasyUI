"use client";

import type { ReactNode } from "react";

import { formatDateTime, type DateInput } from "../format-date";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { DiffRows, type DiffRow } from "./diff-rows";
import { EmptyState } from "./empty-state";
import { InlineNotice } from "./inline-notice";
import { Skeleton } from "./skeleton";
import { SlideOver, type SlideOverProps } from "./slide-over";
import { partId } from "./test-id";
import { VERSION_HISTORY_LABEL_CATALOG, type VersionHistoryDrawerLabels } from "./version-history-drawer-labels";

export type { VersionHistoryDrawerLabels } from "./version-history-drawer-labels";

/** 版本化配置的一版(规则表、参数表的一行历史)。 */
export interface VersionHistoryEntry<V extends object = Record<string, unknown>> {
  version: number | string;
  /** 操作人(显示名)。 */
  createdBy?: string | null;
  createdAt?: DateInput;
  /** 当前生效的一版:标「当前生效」。 */
  active?: boolean;
  /** 本版各字段的值(按 `fields[].key` 取)。 */
  values: V;
  /** 本版说明(如变更原因)。 */
  note?: ReactNode;
}

export interface VersionHistoryField<V extends object = Record<string, unknown>> {
  key: keyof V & string;
  label: ReactNode;
  /** 值的显示;缺省:文字 / 数字原样,布尔「是 / 否」,数组用顿号连接,空值显示表格缺省占位。 */
  render?: (value: unknown, entry: VersionHistoryEntry<V>) => ReactNode;
  /** 是否相同;缺省基本类型 `Object.is`,数组 / 对象按 JSON 比较。 */
  equals?: (before: unknown, after: unknown) => boolean;
}

export interface VersionHistoryDrawerProps<V extends object = Record<string, unknown>> {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** 版本列表,**新版本在前**;每版与紧随其后的一版(上一版)对比。加载前可为 null。 */
  versions: readonly VersionHistoryEntry<V>[] | null | undefined;
  fields: readonly VersionHistoryField<V>[];
  loading?: boolean;
  /** 加载失败:true 用目录文案,或给出原因文字。 */
  error?: boolean | ReactNode;
  onRetry?: () => void;
  /** 每版也列出未变化的字段;缺省 false(只列变化的字段,首个版本列全部)。 */
  showUnchanged?: boolean;
  /** 宽度档位,缺省 lg。 */
  size?: SlideOverProps["size"];
  labels?: Partial<VersionHistoryDrawerLabels>;
  locale?: UiLocale;
  /** 根 test id;每版 `-version-<version>`,其对照 `-version-<version>-diff`,另有 `-error` / `-empty` / `-loading`。 */
  testId?: string;
}

function jsonOf(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function sameValue(before: unknown, after: unknown): boolean {
  if (Object.is(before, after)) return true;
  if (typeof before !== "object" || typeof after !== "object" || before === null || after === null) return false;
  return jsonOf(before) === jsonOf(after);
}

function plainText(value: unknown, text: VersionHistoryDrawerLabels): ReactNode {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? text.yes : text.no;
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map((item) => (typeof item === "object" ? jsonOf(item) : String(item))).join(text.listSeparator);
  return jsonOf(value);
}

/** 一版对上一版的字段行;没有上一版(首个版本)时各行按未变更显示本版的值。 */
function versionDiffRows<V extends object>(entry: VersionHistoryEntry<V>, previous: VersionHistoryEntry<V> | undefined, fields: readonly VersionHistoryField<V>[], text: VersionHistoryDrawerLabels): DiffRow[] {
  return fields.map((field) => {
    const after = entry.values[field.key];
    const show = (value: unknown, owner: VersionHistoryEntry<V>) => (field.render ? field.render(value, owner) : plainText(value, text));
    if (!previous) return { key: field.key, label: field.label, before: null, after: show(after, entry), changed: false };
    const before = previous.values[field.key];
    const changed = !(field.equals ?? sameValue)(before, after);
    return { key: field.key, label: field.label, before: show(before, previous), after: show(after, entry), changed };
  });
}

interface ItemProps<V extends object> {
  entry: VersionHistoryEntry<V>;
  previous: VersionHistoryEntry<V> | undefined;
  fields: readonly VersionHistoryField<V>[];
  showUnchanged: boolean;
  text: VersionHistoryDrawerLabels;
  locale: UiLocale | undefined;
  testId: string | undefined;
}

/** 「操作人 · 时间」;两项都没有时为空串(不渲染)。 */
function metaOf(entry: VersionHistoryEntry<object>, text: VersionHistoryDrawerLabels): string {
  const when = entry.createdAt === undefined || entry.createdAt === null ? "" : formatDateTime(entry.createdAt, { fallback: "" });
  return text.meta(entry.createdBy ?? "", when);
}

function VersionItem<V extends object>({ entry, previous, fields, showUnchanged, text, locale, testId }: ItemProps<V>) {
  const meta = metaOf(entry, text);
  const id = partId(testId, `version-${entry.version}`);
  return (
    <li data-part="version-history-item" data-active={entry.active ? "true" : undefined} className="py-3 first:pt-0" data-test-id={id}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="text-body font-medium text-ink tabular-nums">{text.version(String(entry.version))}</h3>
        {entry.active ? (
          <span data-part="version-history-current" className="shrink-0 whitespace-nowrap text-caption font-medium text-ink">
            {text.active}
          </span>
        ) : null}
        {meta ? <span className="text-caption text-ink-soft tabular-nums">{meta}</span> : null}
      </div>
      {previous ? null : <p className="mt-1 text-caption text-ink-faint">{text.initial}</p>}
      {entry.note ? <p className="mt-1 text-body text-ink-soft">{entry.note}</p> : null}
      <DiffRows
        rows={versionDiffRows(entry, previous, fields, text)}
        hideUnchanged={previous !== undefined && !showUnchanged}
        labels={{ noChanges: text.noChanges }}
        locale={locale}
        testId={partId(id, "diff")}
      />
    </li>
  );
}

function errorMessage(error: VersionHistoryDrawerProps["error"], text: VersionHistoryDrawerLabels): ReactNode {
  return error === true ? text.loadError : error;
}

function DrawerBody<V extends object>(props: VersionHistoryDrawerProps<V> & { text: VersionHistoryDrawerLabels }) {
  const { versions, fields, loading, error, onRetry, text, locale, testId } = props;
  if (error) {
    return <InlineNotice tone="error" message={errorMessage(error, text)} actionLabel={onRetry ? text.retry : undefined} onAction={onRetry} testId={partId(testId, "error")} />;
  }
  // 骨架按库的惯例延迟出现;忙碌状态由外层 `aria-busy` 表达,测试 id 也挂在外层。
  if (loading && !versions?.length) {
    return (
      <div aria-busy="true" data-test-id={partId(testId, "loading")}>
        <Skeleton lines={6} />
      </div>
    );
  }
  if (!versions?.length) return <EmptyState size="section" title={text.empty} testId={partId(testId, "empty")} />;
  return (
    <ol aria-label={text.list} className="divide-y divide-hairline" data-part="version-history-list">
      {versions.map((entry, index) => (
        <VersionItem key={String(entry.version)} entry={entry} previous={versions[index + 1]} fields={fields} showUnchanged={props.showUnchanged ?? false} text={text} locale={locale} testId={testId} />
      ))}
    </ol>
  );
}

/**
 * 版本历史(规则表 / 参数表等版本化配置的一行):新版本在前,每版显示版本号、「当前生效」、操作人与时间,
 * 下方是与上一版的字段对照(`DiffRows`,缺省只列变化的字段);只读。取数由宿主负责(`versions` / `loading` / `error`)。
 */
export function VersionHistoryDrawer<V extends object = Record<string, unknown>>(props: VersionHistoryDrawerProps<V>) {
  const text = useDefaultLabels(VERSION_HISTORY_LABEL_CATALOG, props.labels, props.locale);
  return (
    <SlideOver open={props.open} onClose={props.onClose} locale={props.locale} label={props.title} title={props.title} description={props.description} size={props.size ?? "lg"} testId={props.testId}>
      <DrawerBody {...props} text={text} />
    </SlideOver>
  );
}
