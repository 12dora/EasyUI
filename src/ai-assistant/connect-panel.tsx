"use client";

import { Button } from "../primitives/button";
import { EmptyState } from "../primitives/empty-state";
import { useDefaultLabels } from "../use-default-labels";
import { AI_ASSISTANT_LABEL_CATALOG } from "./ai-labels";
import type { AiConnectPanelProps } from "./types";

/** 邮箱不可用时的说明与入口:未授权、未连接、登录过期。授权与连接都在对方页面完成,这里只给链接。 */
export function AiConnectPanel({ state, href, size = "section", labels: labelsProp, locale, testId = "ai-connect" }: AiConnectPanelProps) {
  const labels = useDefaultLabels(AI_ASSISTANT_LABEL_CATALOG, labelsProp, locale);
  const text = labels.connect[state];
  return (
    <EmptyState
      kind="prerequisite"
      size={size}
      title={text.title}
      description={text.description}
      actions={
        <Button href={href} target="_blank" rel="noreferrer" variant="outline" testId={`${testId}-action`}>
          {text.action}
        </Button>
      }
      testId={testId}
    />
  );
}
