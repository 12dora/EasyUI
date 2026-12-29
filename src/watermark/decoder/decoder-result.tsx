"use client";

import { formatDateTime } from "../../format-date";
import { DescriptionList, type DescriptionItem } from "../../primitives/description-list";
import { InlineNotice } from "../../primitives/inline-notice";
import { partId as part } from "../../primitives/test-id";
import type { DecodeErrorCode, DecodeResult, WatermarkResolution } from "./types";
import type { WatermarkResolveState } from "./use-watermark-resolve";
import type { WatermarkDecoderLabels } from "./watermark-decoder-labels";

export interface DecoderResultProps {
  result: DecodeResult;
  resolution: WatermarkResolveState;
  timeZone: string;
  labels: WatermarkDecoderLabels;
  testId?: string;
}

/** 结果区:没解出 → 一句失败原因;解出 → 查账号(加载 / 失败(可重试时给重试)/ 账号与时间)。 */
export function DecoderResult({ result, resolution, timeZone, labels, testId }: DecoderResultProps) {
  if (!result.ok) {
    const reason = failureReason(result.diagnostics.error, labels);
    return <InlineNotice tone="warning" title={reason.title} message={reason.hint} testId={part(testId, "not-found")} />;
  }
  if (resolution.failed) {
    if (!resolution.retryable) return <InlineNotice tone="error" message={labels.resolveRejected} testId={part(testId, "resolve-error")} />;
    return (
      <InlineNotice tone="error" message={labels.resolveFailed} actionLabel={labels.retry} onAction={resolution.retry} testId={part(testId, "resolve-error")} />
    );
  }
  if (!resolution.data) {
    return (
      <p role="status" className="text-body text-ink-faint" data-test-id={part(testId, "resolving")}>
        {resolution.loading ? labels.resolving : null}
      </p>
    );
  }
  return <ResolvedSummary data={resolution.data} timeZone={timeZone} labels={labels} testId={testId} />;
}

/** 只给用户一句失败原因(由错误码映射),诊断细节不外露。 */
function failureReason(error: DecodeErrorCode | null, labels: WatermarkDecoderLabels): { title: string; hint: string } {
  if (error === "too_small") return { title: labels.tooSmall, hint: labels.tooSmallHint };
  if (error === "crc") return { title: labels.damaged, hint: labels.notFoundHint };
  return { title: labels.notFound, hint: labels.notFoundHint };
}

function ResolvedSummary({ data, timeZone, labels, testId }: { data: WatermarkResolution; timeZone: string; labels: WatermarkDecoderLabels; testId?: string }) {
  // 站点不符:账号查不到是预期,不再给「校验未通过 / 未找到账号」,只说明来自其他站点
  if (!data.siteMatch) {
    return <InlineNotice tone="warning" message={labels.otherSite.replace("{site}", String(data.siteId))} testId={part(testId, "other-site")} />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* 校验未通过不论有没有对应账号都要警示:伪造 / 乱码数字串往往同时查不到人。 */}
      {data.valid ? null : <InlineNotice tone="warning" message={labels.invalid} testId={part(testId, "invalid")} />}
      {data.user ? null : <InlineNotice tone="info" message={labels.unknownUser} testId={part(testId, "unknown-user")} />}
      <DescriptionList title={labels.result} layout="pairs" items={resolutionItems(data, timeZone, labels, testId)} testId={part(testId, "summary")} />
    </div>
  );
}

function resolutionItems(data: WatermarkResolution, timeZone: string, labels: WatermarkDecoderLabels, testId?: string): DescriptionItem[] {
  const time: DescriptionItem = { key: "time", label: labels.time, value: formatDateTime(data.time, { timeZone }) };
  const site: DescriptionItem = { key: "site", label: labels.site, value: String(data.siteId) };
  const user = data.user;
  if (!user) return [time, site];
  return [
    { key: "user", label: labels.user, value: <UserName name={user.name} testId={testId} /> },
    { key: "account", label: labels.account, value: user.username },
    { key: "employee-number", label: labels.employeeNumber, value: user.employeeNumber },
    { key: "email", label: labels.email, value: user.email },
    { key: "status", label: labels.status, value: user.active ? labels.active : labels.inactive },
    time,
    site,
  ];
}

function UserName({ name, testId }: { name: string; testId?: string }) {
  return (
    <span className="font-medium text-ink" data-test-id={part(testId, "user-name")}>
      {name}
    </span>
  );
}
