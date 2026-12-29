"use client";

import { Button } from "antd";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

export interface GuideTourSnoozeOption {
  key: string;
  label: ReactNode;
}

export interface GuideTourSnooze {
  options: readonly GuideTourSnoozeOption[];
  onSelect: (key: string) => void;
}

interface SnoozeActionsProps {
  snooze: GuideTourSnooze;
  /** 触发钮文字(`labels.snooze`)。 */
  label: string;
  testId?: string;
  /** 选中后:先回调宿主,再按「关闭」收口。 */
  onPick: (key: string) => void;
  /** antd 默认的上一步 / 下一步按钮。 */
  children: ReactNode;
}

/** 触发钮文字作前缀时的冒号:跟随文案文字(汉字用全角,其余半角)。 */
function prefixOf(label: string): string {
  return /\p{Script=Han}$/u.test(label) ? `${label}：` : `${label}: `;
}

/**
 * 步骤页脚的「不再显示」:点击后触发钮就地换成「前缀 + 选项」,与标准按钮同一行、在其左侧
 * (不用弹层:浮层 z 档低于引导、会被灰罩盖住)。仅当一行确实放不下时才换行,页脚不溢出。
 */
export function SnoozeActions({ snooze, label, testId, onPick, children }: SnoozeActionsProps) {
  const [expanded, setExpanded] = useState(false);
  const groupRef = useRef<HTMLSpanElement>(null);
  // 触发钮已被换掉,焦点交给第一个选项,键盘用户不丢位置。
  useEffect(() => {
    if (expanded) groupRef.current?.querySelector("button")?.focus();
  }, [expanded]);
  return (
    <>
      {expanded ? (
        <span ref={groupRef} role="group" aria-label={label} className="easy-guide-tour-snooze">
          <span className="easy-guide-tour-snooze-label">{prefixOf(label)}</span>
          {snooze.options.map((option, index) => (
            <Fragment key={option.key}>
              {index > 0 ? (
                <span aria-hidden className="easy-guide-tour-snooze-sep">
                  ·
                </span>
              ) : null}
              <Button type="link" size="small" data-test-id={testId ? `${testId}-snooze-${option.key}` : undefined} onClick={() => onPick(option.key)}>
                {option.label}
              </Button>
            </Fragment>
          ))}
        </span>
      ) : (
        <Button type="link" size="small" data-test-id={testId ? `${testId}-snooze` : undefined} onClick={() => setExpanded(true)}>
          {label}
        </Button>
      )}
      {children}
    </>
  );
}
