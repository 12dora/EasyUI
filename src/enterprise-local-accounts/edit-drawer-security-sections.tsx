"use client";

import { Popconfirm, Switch } from "antd";
import { Button } from "../primitives/button";
import { InlineNotice } from "../primitives/inline-notice";
import { stripBaselinePermissions } from "./grants";
import { DrawerSection, type DrawerSectionContext } from "./edit-drawer-sections";
import { PasswordWithGenerator } from "./password-fields";
import { PermissionPicker } from "./permission-picker";
import type {
  EnterpriseLocalAccountsCapabilities,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
} from "./types";

/** 重置密码分节:成功后清空输入并把明文交给回执弹窗。 */
export function ResetPasswordSection({
  ctx,
  resetPassword,
  setResetPassword,
  resetMustChange,
  setResetMustChange,
  onReceipt,
}: {
  ctx: DrawerSectionContext;
  resetPassword: string;
  setResetPassword: (next: string) => void;
  resetMustChange: boolean;
  setResetMustChange: (next: boolean) => void;
  onReceipt: (password: string) => void;
}) {
  const { detail, labels, adapter, busy, formDisabled, selfDangerLocked, run } = ctx;
  return (
    <DrawerSection title={labels.resetPasswordTitle}>
      <div className="space-y-2.5">
        <PasswordWithGenerator
          value={resetPassword}
          onChange={setResetPassword}
          labels={labels}
          disabled={formDisabled || selfDangerLocked}
          testId={`${ctx.testId}-reset`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-body text-ink">
            <Switch
              checked={resetMustChange}
              onChange={setResetMustChange}
              disabled={formDisabled || selfDangerLocked}
              data-test-id={`${ctx.testId}-reset-must-change`}
            />
            <span>{labels.mustChangePasswordFirstLogin}</span>
          </label>
          <Button
            variant="outline"
            disabled={formDisabled || selfDangerLocked || !resetPassword}
            busy={busy === "password"}
            testId={`${ctx.testId}-reset-password-submit`}
            onClick={() => {
              if (!detail || formDisabled || selfDangerLocked) return;
              const password = resetPassword;
              run(
                "password",
                async () => {
                  await adapter.resetPassword(detail.id, {
                    password,
                    mustChangePassword: resetMustChange,
                  });
                  setResetPassword("");
                  onReceipt(password);
                },
                labels.resetPasswordSuccess,
                labels.resetPasswordFailed,
              );
            }}
          >
            {labels.resetPassword}
          </Button>
        </div>
      </div>
    </DrawerSection>
  );
}

/** 权限分节:版本冲突提示 + 权限选择器。 */
export function PermissionsSection({
  ctx,
  picker,
  grantsConflict,
  onReload,
}: {
  ctx: DrawerSectionContext;
  picker: {
    locale: string;
    catalog: readonly LocalAccountsPermissionCatalogItem[];
    catalogFailed: boolean;
    catalogLoading: boolean;
    effectiveBaseline: readonly string[];
    permissions: LocalGrant[];
    setPermissions: (next: LocalGrant[]) => void;
    capabilities: EnterpriseLocalAccountsCapabilities;
    ensureCatalog: () => Promise<readonly LocalAccountsPermissionCatalogItem[]>;
  };
  grantsConflict: boolean;
  onReload: () => void;
}) {
  const { detail, labels, adapter, formDisabled } = ctx;
  return (
    <DrawerSection>
      <div className="space-y-2.5">
        {grantsConflict ? (
          <InlineNotice
            tone="error"
            message={labels.grantsConflict}
            actionLabel={labels.retry}
            onAction={onReload}
            testId={`${ctx.testId}-grants-conflict`}
          />
        ) : null}
        <PermissionPicker
          labels={labels}
          locale={picker.locale}
          catalog={picker.catalog}
          catalogFailed={picker.catalogFailed}
          catalogLoading={picker.catalogLoading}
          baselinePermissions={picker.effectiveBaseline}
          value={picker.permissions}
          onChange={(next) => picker.setPermissions(stripBaselinePermissions(next, picker.effectiveBaseline))}
          disabled={formDisabled || detail.isAdmin}
          adminLocked={detail.isAdmin}
          isLocalSuperadmin={picker.capabilities.isLocalSuperadmin}
          onRetryCatalog={() => void picker.ensureCatalog()}
          adapter={adapter}
          excludeAccountId={detail.id}
          showCopyFrom={!formDisabled && !detail.isAdmin}
          testId={ctx.testId}
        />
      </div>
    </DrawerSection>
  );
}

/** 危险操作分节:删除账户(成功后关闭抽屉)。 */
export function DangerSection({ ctx, onClose }: { ctx: DrawerSectionContext; onClose: () => void }) {
  const { detail, labels, adapter, busy, run } = ctx;
  const locked = ctx.formDisabled || ctx.selfDangerLocked;
  return (
    <DrawerSection title={labels.dangerSection} danger>
      <Popconfirm
        title={labels.deleteConfirm}
        disabled={locked}
        onConfirm={() =>
          run(
            "delete",
            async () => {
              await adapter.deleteAccount(detail.id);
              onClose();
            },
            labels.deleteSuccess,
            labels.deleteFailed,
          )
        }
      >
        <Button variant="danger" disabled={locked} busy={busy === "delete"} testId={`${ctx.testId}-delete`}>
          {labels.delete}
        </Button>
      </Popconfirm>
    </DrawerSection>
  );
}
