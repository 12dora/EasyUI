"use client";

import { DatePicker, Input, Popconfirm } from "antd";
import { AUTOCOMPLETE_DEFAULT } from "../autocomplete-default";
import { Button } from "../primitives/button";
import dayjs, { type Dayjs } from "dayjs";
import type { ReactNode } from "react";
import { AccountFacts, AccountStatusBadges } from "./account-status";
import { mapExpiryUpdatePatch } from "./serialize";
import type {
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsLabels,
  LocalAccountDetail,
} from "./types";

/** 抽屉内变更动作的统一入口:key 用于 busy 态,成功/失败文案用于 toast。 */
export type RunDrawerMutation = (
  key: string,
  action: () => Promise<void>,
  success: string,
  failure: string,
) => void;

/** 各分节共用的上下文(详情已加载完成)。 */
export type DrawerSectionContext = {
  detail: LocalAccountDetail;
  labels: EnterpriseLocalAccountsLabels;
  adapter: EnterpriseLocalAccountsAdapter;
  busy: string | null;
  formDisabled: boolean;
  selfDangerLocked: boolean;
  run: RunDrawerMutation;
  /** 页面 testId,分节与按钮挂 `${testId}-<部件>`。 */
  testId: string;
};

/** 统一的分节样式:首节无上边线,其余节以发丝线分隔。 */
export function DrawerSection({
  title,
  first = false,
  danger = false,
  children,
  testId,
}: {
  title?: ReactNode;
  first?: boolean;
  danger?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section data-test-id={testId} className={first ? "" : "border-t border-hairline pt-4"}>
      {title ? (
        <h4
          className={`mb-2.5 text-body font-semibold ${danger ? "text-[rgb(var(--signal-ink))]" : "text-ink"}`}
        >
          {title}
        </h4>
      ) : null}
      {children}
    </section>
  );
}

/** 首节:用户名(纯文字)+ 状态徽标(停用 / 已过期 / 待改密);管理员 / 二次验证是属性,小字写在名字下面。 */
export function AccountHeaderSection({
  detail,
  labels,
  testId,
}: {
  detail: LocalAccountDetail;
  labels: EnterpriseLocalAccountsLabels;
  testId: string;
}) {
  return (
    <DrawerSection first>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-prose font-semibold text-ink">{detail.username}</span>
          <AccountFacts account={detail} labels={labels} />
        </span>
        <AccountStatusBadges account={detail} labels={labels} expiredTestId={`${testId}-expired-badge`} />
      </div>
    </DrawerSection>
  );
}

/** 邮箱输入 + 保存按钮。 */
function EmailField({
  ctx,
  email,
  setEmail,
  emailInputId,
}: {
  ctx: DrawerSectionContext;
  email: string;
  setEmail: (next: string) => void;
  emailInputId: string;
}) {
  const { detail, labels, adapter, busy, formDisabled, run } = ctx;
  return (
    <div>
      <label htmlFor={emailInputId} className="mb-1 block text-caption text-ink-soft">
        {labels.email}
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={emailInputId}
          className="min-w-0 flex-1"
          autoComplete={AUTOCOMPLETE_DEFAULT}
          value={email}
          disabled={formDisabled}
          onChange={(event) => setEmail(event.target.value)}
          data-test-id={`${ctx.testId}-edit-email`}
        />
        <Button
          variant="primary"
          busy={busy === "profile"}
          disabled={formDisabled}
          testId={`${ctx.testId}-edit-save-profile`}
          onClick={() =>
            run(
              "profile",
              async () => {
                await adapter.updateAccount(detail.id, { email: email.trim() || null });
              },
              labels.updateSuccess,
              labels.updateFailed,
            )
          }
        >
          {labels.save}
        </Button>
      </div>
    </div>
  );
}

/** 停用/启用、提升/撤销管理员、关闭两步验证。 */
function ProfileActions({ ctx, showAdminToggle }: { ctx: DrawerSectionContext; showAdminToggle: boolean }) {
  const { detail, labels, adapter, busy, run } = ctx;
  const locked = ctx.formDisabled || ctx.selfDangerLocked;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        disabled={locked}
        busy={busy === "status"}
        testId={`${ctx.testId}-toggle-active`}
        onClick={() =>
          run(
            "status",
            async () => {
              await adapter.updateAccount(detail.id, { active: !detail.active });
            },
            labels.statusUpdateSuccess,
            labels.statusUpdateFailed,
          )
        }
      >
        {detail.active ? labels.deactivate : labels.activate}
      </Button>
      {showAdminToggle ? (
        <Button
          variant="outline"
          disabled={locked}
          busy={busy === "admin"}
          testId={`${ctx.testId}-toggle-admin`}
          onClick={() =>
            run(
              "admin",
              async () => {
                await adapter.updateAccount(detail.id, { isAdmin: !detail.isAdmin });
              },
              labels.adminUpdateSuccess,
              labels.adminUpdateFailed,
            )
          }
        >
          {detail.isAdmin ? labels.demoteAdmin : labels.promoteAdmin}
        </Button>
      ) : null}
      {detail.totpEnabled ? (
        <Popconfirm
          title={labels.disableTotpConfirm}
          disabled={locked}
          onConfirm={() =>
            run(
              "totp",
              async () => {
                await adapter.disableTotp(detail.id);
              },
              labels.disableTotpSuccess,
              labels.disableTotpFailed,
            )
          }
        >
          <Button variant="danger" disabled={locked} busy={busy === "totp"} testId={`${ctx.testId}-disable-totp`}>
            {labels.disableTotp}
          </Button>
        </Popconfirm>
      ) : null}
    </div>
  );
}

/** 基本资料分节。 */
export function ProfileSection({
  ctx,
  email,
  setEmail,
  emailInputId,
  showAdminToggle,
}: {
  ctx: DrawerSectionContext;
  email: string;
  setEmail: (next: string) => void;
  emailInputId: string;
  showAdminToggle: boolean;
}) {
  return (
    <DrawerSection title={ctx.labels.profileSection}>
      <div className="ui-stack-sm">
        <EmailField ctx={ctx} email={email} setEmail={setEmail} emailInputId={emailInputId} />
        <ProfileActions ctx={ctx} showAdminToggle={showAdminToggle} />
      </div>
    </DrawerSection>
  );
}

/** 有效期分节(仅超管、非管理员目标、非本人)。 */
export function ExpirySection({
  ctx,
  expiresAt,
  setExpiresAt,
}: {
  ctx: DrawerSectionContext;
  expiresAt: Dayjs | null;
  setExpiresAt: (next: Dayjs | null) => void;
}) {
  const { detail, labels, adapter, busy, formDisabled, run } = ctx;
  return (
    <DrawerSection title={labels.expiresAt} testId={`${ctx.testId}-expiry-editor`}>
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker
          showTime
          allowClear
          className="min-w-55 flex-1"
          value={expiresAt}
          onChange={(value) => setExpiresAt(value)}
          disabled={formDisabled}
          disabledDate={(current) => Boolean(current && current.isBefore(dayjs().startOf("day")))}
          placeholder={labels.expiresAtPermanent}
          data-test-id={`${ctx.testId}-edit-expires-at`}
        />
        <Button
          variant="outline"
          disabled={formDisabled}
          busy={busy === "expiry"}
          testId={`${ctx.testId}-save-expiry`}
          onClick={() =>
            run(
              "expiry",
              async () => {
                await adapter.updateAccount(detail.id, mapExpiryUpdatePatch(expiresAt));
              },
              labels.updateSuccess,
              labels.updateFailed,
            )
          }
        >
          {labels.save}
        </Button>
        <Button
          variant="outline"
          disabled={formDisabled || !detail.expiresAt}
          busy={busy === "clear-expiry"}
          testId={`${ctx.testId}-clear-expiry`}
          onClick={() =>
            run(
              "clear-expiry",
              async () => {
                await adapter.updateAccount(detail.id, { expiresAt: null });
                setExpiresAt(null);
              },
              labels.updateSuccess,
              labels.updateFailed,
            )
          }
        >
          {labels.clearExpiry}
        </Button>
      </div>
      <p className="mb-0 mt-1.5 text-caption text-ink-faint">{labels.expiresAtHint}</p>
    </DrawerSection>
  );
}
