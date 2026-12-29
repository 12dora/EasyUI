"use client";

import { STATUS_TEXT_CLASS, STATUS_TEXT_FAINT_CLASS } from "./status-text";

/**
 * 启用 / 停用状态:普通文字,不画徽标(正常态不抢眼,UI-RULES §3)。
 * 「开」= `text-ink-soft`(与 StatusBadge 的 `none` 同色),「关」= 更淡的 `text-ink-faint`;两种状态都始终显示文字,
 * 表格 / 页头 / `Section` 槽里不会出现空白格。`ActiveBadge`(active)与 `EnabledBadge`(enabled)只是属性命名不同,
 * 输出同为纯文字 `<span>`,不是 `Badge`。
 */
function StateText({ on, onLabel, offLabel, testId }: { on: boolean; onLabel: string; offLabel: string; testId?: string }) {
  return (
    <span className={on ? STATUS_TEXT_CLASS : STATUS_TEXT_FAINT_CLASS} data-part="state-text" data-state={on ? "on" : "off"} data-test-id={testId}>
      {on ? onLabel : offLabel}
    </span>
  );
}

export function ActiveBadge({
  active,
  activeLabel,
  inactiveLabel,
  testId,
}: {
  testId?: string;
  active: boolean;
  activeLabel: string;
  inactiveLabel: string;
}) {
  return <StateText on={active} onLabel={activeLabel} offLabel={inactiveLabel} testId={testId} />;
}

export function EnabledBadge({
  enabled,
  enabledLabel,
  disabledLabel,
  testId,
}: {
  testId?: string;
  enabled: boolean;
  enabledLabel: string;
  disabledLabel: string;
}) {
  return <StateText on={enabled} onLabel={enabledLabel} offLabel={disabledLabel} testId={testId} />;
}
