"use client";

import { EnabledBadge } from "../primitives/active-badge";
import { StatusBadge } from "../primitives/status-badge";
import type { EnterpriseLocalAccountsLabels } from "./types";

/** 账户状态与属性所需的字段(列表项与详情共用)。 */
export interface AccountStateFacts {
  active: boolean;
  expired: boolean;
  mustChangePassword: boolean;
  isAdmin: boolean;
  totpEnabled: boolean;
}

/**
 * 状态列 / 抽屉头的状态徽标:停用(或已启用)、已过期、待改密 —— 至多三枚,都是状态与异常。
 * 管理员、二次验证是账户属性,不在这里画徽标(见 {@link AccountFacts})。
 */
export function AccountStatusBadges({
  account,
  labels,
  expiredTestId,
}: {
  account: AccountStateFacts;
  labels: EnterpriseLocalAccountsLabels;
  /** 「已过期」徽标的 data-test-id。 */
  expiredTestId: string;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <EnabledBadge enabled={account.active} enabledLabel={labels.active} disabledLabel={labels.inactive} />
      {account.expired ? <StatusBadge status="expired" labels={{ expired: labels.expired }} testId={expiredTestId} /> : null}
      {account.mustChangePassword ? (
        <StatusBadge status="pending" labels={{ pending: labels.mustChangePassword }} />
      ) : null}
    </span>
  );
}

/**
 * 账户属性(管理员 / 已开二次验证):普通文字,没有就不渲染。
 * 列表里「权限」列已经写了管理员,传 `omitAdmin` 避免同一行写两遍。
 */
export function AccountFacts({ account, labels, omitAdmin = false }: { account: AccountStateFacts; labels: EnterpriseLocalAccountsLabels; omitAdmin?: boolean }) {
  const facts = [account.isAdmin && !omitAdmin ? labels.admin : null, account.totpEnabled ? labels.totpEnabled : null].filter(
    (text): text is string => text !== null,
  );
  if (facts.length === 0) return null;
  return <span className="text-caption text-ink-soft">{facts.join(" · ")}</span>;
}
