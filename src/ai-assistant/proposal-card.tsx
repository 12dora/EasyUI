"use client";

import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";

import { joinLabels } from "../format";
import { Icon } from "../icons/icon";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { ActionRow } from "../primitives/action-row";
import { Button } from "../primitives/button";
import { Card } from "../primitives/card";
import { CardBody } from "../primitives/card-body";
import { CardHeader } from "../primitives/card-header";
import { isImeKeyEvent } from "../primitives/ime";
import { InlineNotice } from "../primitives/inline-notice";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { AI_ASSISTANT_LABEL_CATALOG, type AiAssistantLabels } from "./ai-labels";
import { evidenceAt } from "./ai-model";
import { IssueText } from "./issue-text";
import { ProposalFields } from "./proposal-fields";
import { ProposalMatch } from "./proposal-match";
import type { AiProposal, AiProposalCardProps } from "./types";
import { useProposalDraft, type ProposalDraft } from "./use-proposal-draft";

const INVALID = "[aria-invalid='true']:not([type='hidden'])";

/** 焦点落到第一处要处理的地方:报错的控件,没有时是候选单选。 */
function focusFirstError(root: HTMLElement | null): void {
  const target = root?.querySelector<HTMLElement>(INVALID) ?? root?.querySelector<HTMLElement>("[data-part='ai-match'][data-state='ambiguous'] input");
  target?.focus();
}

/**
 * 一条待确认的登记内容:核对、修改、确认写入或忽略。错误拦住确认,提醒不拦;
 * 写入 / 忽略后收成一行。Ctrl(⌘)+ Enter = 确认写入。
 */
export function AiProposalCard(props: AiProposalCardProps) {
  const { proposal, blockedBy, onEvidence, renderEntity, labels: labelsProp, testId } = props;
  const locale = resolveUiLocale(props.locale, useUiLocale());
  const labels = useDefaultLabels(AI_ASSISTANT_LABEL_CATALOG, labelsProp, locale);
  const draft = useProposalDraft(proposal, props, labels);
  const root = useRef<HTMLElement>(null);
  useFocusAfterSettled(draft.state, root);

  const blocked = blockReason(draft, blockedBy, labels);
  const confirm = () => {
    if (!blocked) void draft.apply();
    else focusFirstError(root.current);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.defaultPrevented || isImeKeyEvent(event.nativeEvent)) return;
    event.preventDefault();
    confirm();
  };
  if (draft.state !== "pending") {
    return (
      <section ref={root} tabIndex={-1} aria-label={proposal.title} className="rounded-lg outline-none" data-part="ai-proposal" data-state={draft.state} data-test-id={testId}>
        <SettledLine proposal={proposal} draft={draft} labels={labels} testId={testId} />
      </section>
    );
  }
  const cardIssues = draft.issues.filter((issue) => !issue.field);
  return (
    <section ref={root} aria-label={proposal.title} aria-busy={draft.busy !== null} onKeyDown={onKeyDown} data-part="ai-proposal" data-state="pending" data-test-id={testId}>
      <Card>
        <CardHeader title={proposal.title} titleAs="h3" description={proposal.subject} />
        <CardBody>
          <div className="ui-stack">
            {(proposal.matches ?? []).map((match) => (
              <ProposalMatch
                key={match.field}
                match={match}
                value={draft.values[match.field]}
                onChange={(value) => draft.setValue(match.field, value)}
                labels={labels}
                testId={testId ? `${testId}-match-${match.field}` : undefined}
              />
            ))}
            {cardIssues.map((issue) => (
              <InlineNotice key={issue.message} tone={issue.level} message={<IssueText issue={issue} />} />
            ))}
            <ProposalFields
              proposal={proposal}
              draft={draft}
              onFocusPath={(path) => onEvidence?.(evidenceAt(proposal.evidence, path))}
              renderEntity={renderEntity}
              labels={labels}
              testId={testId}
            />
            <UpdateNote notice={draft.notice} labels={labels} locale={locale} testId={testId} />
            {draft.failure ? <InlineNotice tone="error" message={draft.failure} testId={testId ? `${testId}-failure` : undefined} /> : null}
            <ActionRow align="right" className="mt-[var(--ui-gap-lg,16px)]!" left={blocked ? <span className="text-caption text-ink-soft">{blocked}</span> : undefined}>
              <Button variant="ghost" onClick={() => void draft.dismiss()} busy={draft.busy === "dismiss"} aria-disabled={draft.busy === "apply" || undefined} testId={testId ? `${testId}-dismiss` : undefined}>
                {labels.dismiss}
              </Button>
              <Button
                variant="primary"
                blockedReason={blocked}
                onBlockedClick={() => focusFirstError(root.current)}
                aria-disabled={draft.busy === "dismiss" || undefined}
                busy={draft.busy === "apply"}
                onClick={confirm}
                testId={testId ? `${testId}-confirm` : undefined}
              >
                {labels.confirm}
              </Button>
            </ActionRow>
          </div>
        </CardBody>
      </Card>
    </section>
  );
}

/** 值随目标更新了:写出是哪些字段;确认时才发现的,另请本人先核对。 */
function UpdateNote({ notice, labels, locale, testId }: { notice: ProposalDraft["notice"]; labels: AiAssistantLabels; locale: UiLocale; testId?: string }) {
  if (!notice) return null;
  const names = notice.updated.length > 0 ? labels.updated(joinLabels(notice.updated, { locale })) : undefined;
  const id = testId ? `${testId}-updated` : undefined;
  if (notice.review) return <InlineNotice tone="warning" title={names ? labels.reviewUpdated : undefined} message={names ?? labels.reviewUpdated} testId={id} />;
  return (
    <p className="m-0 text-caption text-ink-soft" role="status" data-part="ai-updated" data-test-id={id}>
      {names}
    </p>
  );
}

function blockReason(draft: ProposalDraft, blockedBy: string | undefined, labels: AiAssistantLabels): string | undefined {
  if (blockedBy) return labels.dependsOn(blockedBy);
  return draft.errorCount > 0 ? labels.toFix(draft.errorCount) : undefined;
}

/** 本人操作后卡片收成一行,原来的按钮没了:焦点留在这一行,不掉回页面开头。 */
function useFocusAfterSettled(state: AiProposal["state"], root: RefObject<HTMLElement | null>): void {
  const previous = useRef(state);
  useEffect(() => {
    const settled = previous.current === "pending" && state !== "pending";
    previous.current = state;
    if (settled && (document.activeElement === document.body || document.activeElement === null)) root.current?.focus({ preventScroll: true });
  }, [state, root]);
}

/** 处理完的一行:结果、内容、记录链接。 */
function SettledLine({ proposal, draft, labels, testId }: { proposal: AiProposal; draft: ProposalDraft; labels: AiAssistantLabels; testId?: string }) {
  const applied = draft.state === "applied";
  return (
    <Card size="sm">
      <CardBody>
        <div className="flex min-h-8 min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-body" role="status">
          <span className={`flex shrink-0 items-center gap-1.5 ${applied ? "text-evergreen-ink" : "text-ink-faint"}`}>
            {applied ? <Icon glyph="check" size={16} /> : null}
            {applied ? labels.applied : labels.dismissed}
          </span>
          <span className="min-w-0 flex-1 truncate text-ink-soft">{[proposal.title, proposal.subject].filter(Boolean).join(" · ")}</span>
          {applied && draft.target ? (
            <Button variant="link" inline href={draft.target.href} testId={testId ? `${testId}-target` : undefined}>
              {draft.target.label}
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}
