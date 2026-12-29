"use client";

/**
 * 表格自带的列设置按钮按需加载:浮层、勾选框、拖动排序只在开了 `columnSettings` 的表格上才下载,不进每张表的首屏包。
 *
 * 加载期间(与加载失败时)的入口是活的,与真按钮同变体、同尺寸、同图标与文字,揭示时版面不跳(同 `CardHeaderActions` 的「⋯」):
 * 点击 / Enter / 空格记下「要打开」,浮层代码到达后直接打开;入口持有焦点时焦点交给真按钮;
 * 失败态点击重新加载,成功后同样打开。
 */

import { useEffect, useRef, type FocusEvent, type MouseEvent } from "react";

import { Icon } from "../icons/icon";
import { Button } from "../primitives/button";
import { FEEDBACK_INK_ON_SOFT } from "../primitives/feedback-tone";
import { lazyPart } from "../primitives/lazy-part";
import { useDefaultLabels } from "../use-default-labels";
import type { ColumnSettingsProps } from "./column-settings";
import { COLUMN_SETTINGS_LABEL_CATALOG } from "./column-settings-labels";

/**
 * 分包到达前入口上的操作与焦点,真按钮挂上后接过:`open` = 加载期间激活过,到达后直接打开;
 * `focus` = 入口持有焦点,到达后焦点交给真按钮。
 */
export interface ColumnSettingsHandoff {
  open: boolean;
  focus: boolean;
}

export type LazyColumnSettingsProps = ColumnSettingsProps<object> & { handoff: ColumnSettingsHandoff };

function PendingTrigger({ labels: labelsProp, locale, testId, handoff, onRetry }: LazyColumnSettingsProps & { onRetry?: () => void }) {
  const labels = useDefaultLabels(COLUMN_SETTINGS_LABEL_CATALOG, labelsProp, locale);
  const ref = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  // 激活后入口在「加载中 / 失败」间换节点:焦点原在入口上时接力给新节点。
  useEffect(() => {
    if (handoff.open && handoff.focus) ref.current?.focus();
  }, [handoff]);
  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    handoff.open = true;
    handoff.focus = document.activeElement === event.currentTarget;
    onRetry?.();
  };
  const onBlur = (event: FocusEvent<HTMLButtonElement>) => {
    if (event.relatedTarget) handoff.focus = false;
  };
  return (
    <Button
      ref={ref}
      variant="ghost"
      size="sm"
      aria-haspopup="dialog"
      aria-expanded={false}
      className={onRetry ? FEEDBACK_INK_ON_SOFT.error.text : undefined}
      onClick={onClick}
      onFocus={() => {
        handoff.focus = true;
      }}
      onBlur={onBlur}
      testId={testId}
      data-state={onRetry ? "failed" : "loading"}
    >
      <Icon glyph="table" size={14} />
      {labels.columnSettings}
    </Button>
  );
}

const LazyPart = /* @__PURE__ */ lazyPart<LazyColumnSettingsProps>(() => import("./column-settings-handoff").then((module) => module.HandoffColumnSettings), {
  fallback: (props) => <PendingTrigger {...props} />,
  failure: (props, retry) => <PendingTrigger {...props} onRetry={retry} />,
});

/** 表格工具条上的列设置按钮(按需加载);交接状态按实例保存,跨加载中 / 失败 / 到达三种形态。 */
export function LazyColumnSettings(props: ColumnSettingsProps<object>) {
  const handoff = useRef<ColumnSettingsHandoff>({ open: false, focus: false }).current;
  // 按钮整个移除(关掉 `columnSettings`、工具条换掉)时清掉未兑现的交接:之后再挂上不会自己打开或抢焦点。
  // 加载中 → 到达只在 LazyPart 内部换节点,不经过这里。
  useEffect(
    () => () => {
      handoff.open = false;
      handoff.focus = false;
    },
    [handoff],
  );
  return <LazyPart {...props} handoff={handoff} />;
}
