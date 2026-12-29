"use client";

import { Button } from "../primitives/button";
import { ChoiceList, type ChoiceOption } from "../primitives/choice-list";
import type { AiAssistantLabels } from "./ai-labels";
import { isEntity, matchView, type MatchView } from "./ai-model";
import type { AiEntityValue, AiMatch, AiValue } from "./types";

export interface ProposalMatchProps {
  match: AiMatch;
  value: AiValue | undefined;
  onChange: (value: AiEntityValue) => void;
  labels: AiAssistantLabels;
  testId?: string;
}

/** 「都不是,新建」在单选组里的取值;不会与记录 id 相撞(id 前都加 `id:`)。 */
const CREATE = "new";
const keyOf = (id: string): string => `id:${id}`;

function chosenKey(value: AiValue | undefined): string | null {
  if (!isEntity(value)) return null;
  return value.id === null ? CREATE : keyOf(value.id);
}

/** 与已有记录的关系:已匹配 / 将新建 / 有几个相近的要选。有候选时选后仍可改选。 */
export function ProposalMatch({ match, value, onChange, labels, testId }: ProposalMatchProps) {
  const view = matchView(match, value);
  const candidates = match.state === "ambiguous" ? (match.candidates ?? []) : [];
  const options: ChoiceOption[] = candidates.map((candidate) => ({ value: keyOf(candidate.id), title: candidate.label, description: candidate.detail }));
  if (candidates.length > 0 && match.newLabel) options.push({ value: CREATE, title: labels.createNew(match.newLabel) });
  const pick = (key: string) => {
    const candidate = candidates.find((item) => keyOf(item.id) === key);
    onChange(candidate ? { id: candidate.id, label: candidate.label } : { id: null, label: match.newLabel ?? "" });
  };
  return (
    <div className="flex min-w-0 flex-col gap-1" data-part="ai-match" data-state={view.state} data-test-id={testId}>
      <MatchLine match={match} view={view} labels={labels} testId={testId} />
      {options.length > 0 ? <ChoiceList variant="compact" options={options} value={chosenKey(value)} onChange={pick} aria-label={match.noun} testId={testId ? `${testId}-choice` : undefined} /> : null}
    </div>
  );
}

function MatchLine({ match, view, labels, testId }: { match: AiMatch; view: MatchView; labels: AiAssistantLabels; testId?: string }) {
  if (view.state === "ambiguous") return <p className="text-body text-status-pending-ink">{labels.ambiguous(match.noun, view.count)}</p>;
  if (view.state === "new") return <p className="text-body text-ink-soft">{labels.isNew(match.noun)}</p>;
  const { label, detail, href } = view.record;
  return (
    <p className="min-w-0 break-words text-body text-ink-soft">
      {labels.matched(match.noun)}{" "}
      {href ? (
        <Button variant="link" inline href={href} target="_blank" rel="noreferrer" testId={testId ? `${testId}-link` : undefined}>
          {label}
        </Button>
      ) : (
        <span className="text-ink">{label}</span>
      )}
      {detail ? <span className="text-ink-faint"> {detail}</span> : null}
    </p>
  );
}
