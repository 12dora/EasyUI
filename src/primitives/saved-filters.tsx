"use client";

import { useRef, useState, type ReactNode } from "react";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { SAVED_FILTER_BAR_LABEL_CATALOG, type SavedFilterBarLabels } from "./saved-filters-labels";
import { useRemovalFocus, type RemovalSlot } from "./saved-filters-focus";
import { useSavedFilterMutations, type SavedFilterMutationHandlers } from "./saved-filters-mutations";
import { SavedFilterNameDialog, type SavedFilterNameRequest } from "./saved-filters-name-dialog";
import { SavedFilterAction, SavedFilterError, SavedFilterLoading, SavedFilterPills, useSavedFilterPresence } from "./saved-filters-parts";
import { partId } from "./test-id";
import { SavedFilterSeparator } from "./saved-filters-separator";
import type { SavedFilter } from "./saved-filters-store";

export { SAVED_FILTER_BAR_LABEL_CATALOG, type SavedFilterBarLabels } from "./saved-filters-labels";
export { splitVisible } from "./saved-filters-parts";
export { localSavedFilterStorage, savedFilterStorageKey, useSavedFilters, type SavedFilter, type SavedFilterStorage, type SavedFilterViewState, type SavedFiltersApi, type UseSavedFiltersOptions } from "./saved-filters-store";

interface SavedFilterBarBaseProps<Q> extends SavedFilterMutationHandlers<Q> {
  /** 条目(本地 `useSavedFilters().items` 或服务端查询结果;服务端时请传稳定引用)。 */
  items: readonly SavedFilter<Q>[];
  /** 当前生效的条目 id:该胶囊为 action 选中态(aria-pressed)。 */
  activeId?: string | null;
  /** 点击胶囊 / 溢出浮层里的胶囊:宿主把 `item.query` 写回查询状态。 */
  onApply: (item: SavedFilter<Q>) => void;
  /** 命名框里预填的名称(如当前条件摘要);缺省空,超过 `nameMaxLength` 时截断。 */
  defaultSaveName?: string;
  /** 名称上限(字符数),默认 30:胶囊约显示 10 个汉字,再长只是省略。宿主按服务端字段长度调整。 */
  nameMaxLength?: number;
  /**
   * 条目所属范围(如 `${accountId}:${viewId}`,同 `useSavedFilters().scope`)。变化时撤掉上一范围的「撤销」提示;
   * 条卸载时同样撤掉。
   */
  scope?: string;
  /** 直接显示的胶囊数,其余收进「+N」浮层。默认 4。 */
  visibleCount?: number;
  /** 条目加载中(服务端首屏):胶囊位置显示骨架。 */
  loading?: boolean;
  /** 条目加载失败:`true` 用目录文案,也可传自定义说明。 */
  error?: ReactNode;
  /** 加载失败时的「重试」。 */
  onRetry?: () => void;
  /** 胶囊组的读屏名;缺省 `labels.title`。 */
  "aria-label"?: string;
  labels?: Partial<SavedFilterBarLabels>;
  /** 文案语言;缺省 UiLocaleProvider → 中文。 */
  locale?: UiLocale;
  /** 命名框的入场 / 退场动效,同 `Dialog motion`。 */
  motion?: MotionProp;
  /** `row` 时加在根节点;`inline` 时加在胶囊组(`display: contents`,一般不需要)。 */
  className?: string;
  /**
   * 胶囊组 `data-test-id`;胶囊 `${testId}-chip-${id}`(其下 `-body` / `-remove` / `-label`),
   * 溢出 `${testId}-more` / `${testId}-more-panel`,动作 `${testId}-save` / `${testId}-rename`,
   * 命名框 `${testId}-dialog`(输入 `-dialog-name`、确认 `-dialog-submit`),
   * 分隔线 `${testId}-separator`,加载 / 失败 `${testId}-loading` / `${testId}-error` / `${testId}-retry`。
   */
  testId?: string;
}

/** `row`(缺省):独立一行,放在 `FilterBar` 上方,有「重命名」。 */
interface RowPlacementProps<Q> {
  placement?: "row";
  /** 重命名当前生效条目(条上的直接动作,打开命名框)。 */
  onRename?: SavedFilterMutationHandlers<Q>["onRename"];
}

/** `inline`:作为片段并入宿主动作行(如 [搜索][重置] | 胶囊 … [保存搜索]),不做重命名。 */
interface InlinePlacementProps {
  placement: "inline";
  onRename?: never;
}

export type SavedFilterBarProps<Q = unknown> = SavedFilterBarBaseProps<Q> & (RowPlacementProps<Q> | InlinePlacementProps);

type Model<Q> = ReturnType<typeof useSavedFilterBar<Q>>;

function useSavedFilterBar<Q>(props: SavedFilterBarProps<Q>) {
  const labels = useDefaultLabels(SAVED_FILTER_BAR_LABEL_CATALOG, props.labels, props.locale);
  const mutations = useSavedFilterMutations(props.items, props, labels, props.scope);
  const rootRef = useRef<HTMLDivElement>(null);
  const requestFocus = useRemovalFocus(rootRef, mutations.items);
  const remove = (item: SavedFilter<Q>, slot: RemovalSlot) => {
    requestFocus(item.id, slot);
    mutations.remove(item);
  };
  const presence = useSavedFilterPresence(mutations.items, props.activeId, props.visibleCount ?? 4);
  const [request, setRequest] = useState<SavedFilterNameRequest | null>(null);
  const active = mutations.items.find((item) => item.id === props.activeId);
  const submitName = (label: string) => {
    const target = request?.id ? mutations.items.find((item) => item.id === request.id) : undefined;
    setRequest(null);
    if (target) mutations.rename(target, label);
    else mutations.save(label);
  };
  return { labels, mutations, presence, rootRef, remove, request, setRequest, active, submitName };
}

/** 胶囊区:加载 → 骨架;失败 → 说明 + 重试;否则胶囊 + 「+N」。 */
function PillsArea<Q>({ props, model }: { props: SavedFilterBarProps<Q>; model: Model<Q> }) {
  const { labels, mutations } = model;
  if (props.loading) return <SavedFilterLoading labels={labels} testId={props.testId} />;
  if (props.error) return <SavedFilterError error={props.error} onRetry={props.onRetry} labels={labels} testId={props.testId} />;
  return (
    <SavedFilterPills
      presence={model.presence}
      pending={mutations.pending}
      busyIds={mutations.busyIds}
      activeId={props.activeId}
      onApply={props.onApply}
      onRemove={props.onRemove ? model.remove : undefined}
      labels={labels}
      locale={props.locale}
      testId={props.testId}
    />
  );
}

function Actions<Q>({ props, model }: { props: SavedFilterBarProps<Q>; model: Model<Q> }) {
  const { labels, active, setRequest } = model;
  const inline = props.placement === "inline";
  const size = inline ? undefined : "sm";
  return (
    <>
      {props.onSave ? <SavedFilterAction glyph="star" label={labels.save} size={size} onClick={() => setRequest({ mode: "save", initial: props.defaultSaveName ?? "" })} testId={partId(props.testId, "save")} /> : null}
      {!inline && props.onRename && active ? <SavedFilterAction label={labels.rename} size={size} onClick={() => setRequest({ mode: "rename", initial: active.label, id: active.id })} testId={partId(props.testId, "rename")} /> : null}
    </>
  );
}

function NameDialog<Q>({ props, model }: { props: SavedFilterBarProps<Q>; model: Model<Q> }) {
  return (
    <SavedFilterNameDialog
      request={model.request}
      existing={model.mutations.items}
      maxLength={props.nameMaxLength ?? 30}
      onSubmit={model.submitName}
      onClose={() => model.setRequest(null)}
      labels={model.labels}
      locale={props.locale}
      motion={props.motion}
      testId={partId(props.testId, "dialog")}
    />
  );
}

function isEmpty<Q>(props: SavedFilterBarProps<Q>, model: Model<Q>): boolean {
  const { visibleEntries, hiddenEntries } = model.presence;
  // 退场中的胶囊也算在场:最后一枚被删时整条等收起结束再卸载。
  return !props.loading && !props.error && visibleEntries.length === 0 && hiddenEntries.length === 0 && model.mutations.pending.length === 0 && !props.onSave;
}

/** 行内放置:分隔线 + `display: contents` 的胶囊组,子项直接参与宿主动作行的换行。 */
function InlineBar<Q>({ props, model }: { props: SavedFilterBarProps<Q>; model: Model<Q> }) {
  return (
    <>
      <SavedFilterSeparator nextRef={model.rootRef} testId={props.testId} />
      <div ref={model.rootRef} role="group" aria-label={props["aria-label"] ?? model.labels.title} aria-busy={props.loading || undefined} className={`contents ${props.className ?? ""}`.trim()} data-part="saved-filter-bar" data-placement="inline" data-test-id={props.testId}>
        <PillsArea props={props} model={model} />
        <Actions props={props} model={model} />
      </div>
      <NameDialog props={props} model={model} />
    </>
  );
}

function RowBar<Q>({ props, model }: { props: SavedFilterBarProps<Q>; model: Model<Q> }) {
  return (
    <div ref={model.rootRef} role="group" aria-label={props["aria-label"] ?? model.labels.title} aria-busy={props.loading || undefined} className={`flex min-w-0 flex-wrap items-center gap-2 ${props.className ?? ""}`.trim()} data-part="saved-filter-bar" data-placement="row" data-test-id={props.testId}>
      <PillsArea props={props} model={model} />
      <Actions props={props} model={model} />
      <NameDialog props={props} model={model} />
    </div>
  );
}

/**
 * 已保存的搜索:点击胶囊应用命名查询,当前生效项为 action 选中态;胶囊文字超长省略、浮层给全名;
 * 胶囊 × 删除(细指针悬停才显示,触屏常显),焦点交给相邻胶囊(下一枚 → 上一枚 → 条上第一个动作);
 * 给了 `onRestore` 时出「撤销」提示(`scope` 变化或卸载即撤掉);超过 `visibleCount`(默认 4)收进「+N」浮层;
 * 「保存搜索」是条上的直接动作,打开库内命名框(查空、查重)。
 * 条目可来自服务端:`loading` / `error` + `onRetry`,保存 / 重命名 / 删除乐观落到界面,回调返回的 Promise 被拒绝即回滚并提示。
 * `placement="inline"` 作为片段并入宿主动作行,分隔线随换行显隐;本地持久化见 `useSavedFilters`。
 */
export function SavedFilterBar<Q = unknown>(props: SavedFilterBarProps<Q>): ReactNode {
  const model = useSavedFilterBar(props);
  if (isEmpty(props, model)) return null;
  return props.placement === "inline" ? <InlineBar props={props} model={model} /> : <RowBar props={props} model={model} />;
}
