"use client";

import { Drawer, Skeleton, Space } from "antd";
import { Button } from "../primitives/button";
import {
  cloneElement,
  isValidElement,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { InlineNotice } from "../primitives/inline-notice";
import { toast } from "../toast";
import { isVersionConflictError, stripBaselinePermissions } from "./grants";
import { computeEditDrawerAccess, type EditDrawerAccess } from "./edit-drawer-access";
import {
  AccountHeaderSection,
  ExpirySection,
  ProfileSection,
  type DrawerSectionContext,
} from "./edit-drawer-sections";
import { DangerSection, PermissionsSection, ResetPasswordSection } from "./edit-drawer-security-sections";
import { PasswordReceiptModal } from "./password-fields";
import { useAccountDetail } from "./use-account-detail";
import type {
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsCapabilities,
  EnterpriseLocalAccountsLabels,
  LocalAccountsPermissionCatalogItem,
} from "./types";

type EditAccountDrawerProps = {
  accountId: string | null;
  open: boolean;
  canManage: boolean;
  capabilities: EnterpriseLocalAccountsCapabilities;
  labels: EnterpriseLocalAccountsLabels;
  locale: string;
  catalog: readonly LocalAccountsPermissionCatalogItem[];
  /** True only after a successful catalog load (fail-closed gate for non-superadmins). */
  catalogLoaded: boolean;
  catalogFailed: boolean;
  catalogLoading: boolean;
  baselinePermissions: readonly string[];
  ensureCatalog: () => Promise<readonly LocalAccountsPermissionCatalogItem[]>;
  adapter: EnterpriseLocalAccountsAdapter;
  onClose: () => void;
  onChanged: () => Promise<void>;
  /** 页面 testId:抽屉 `${testId}-edit-drawer`,各分节与按钮 `${testId}-<部件>`。 */
  testId: string;
};

type AccountDetailState = ReturnType<typeof useAccountDetail>;

/** 抽屉外壳统一挂 test id。 */
function renderDrawerWithTestId(node: ReactNode, testId: string): ReactNode {
  return isValidElement(node)
    ? cloneElement(node as ReactElement<Record<string, unknown>>, {
        "data-test-id": `${testId}-edit-drawer`,
      })
    : node;
}

/** 详情加载完成后的抽屉正文:各分节依次排列。 */
function EditDrawerContent({
  ctx,
  props,
  state,
  access,
  emailInputId,
}: {
  ctx: DrawerSectionContext;
  props: EditAccountDrawerProps;
  state: AccountDetailState;
  access: EditDrawerAccess;
  emailInputId: string;
}) {
  return (
    <div className="ui-stack">
      <AccountHeaderSection detail={ctx.detail} labels={ctx.labels} testId={ctx.testId} />
      <ProfileSection
        ctx={ctx}
        email={state.email}
        setEmail={state.setEmail}
        emailInputId={emailInputId}
        showAdminToggle={access.showAdminToggle}
      />
      {access.showExpiryEditor ? (
        <ExpirySection ctx={ctx} expiresAt={state.expiresAt} setExpiresAt={state.setExpiresAt} />
      ) : null}
      <ResetPasswordSection
        ctx={ctx}
        resetPassword={state.resetPassword}
        setResetPassword={state.setResetPassword}
        resetMustChange={state.resetMustChange}
        setResetMustChange={state.setResetMustChange}
        onReceipt={state.setReceiptPassword}
      />
      <PermissionsSection
        ctx={ctx}
        grantsConflict={state.grantsConflict}
        onReload={() => void state.loadDetail()}
        picker={{
          locale: props.locale,
          catalog: props.catalog,
          catalogFailed: props.catalogFailed,
          catalogLoading: props.catalogLoading,
          effectiveBaseline: access.effectiveBaseline,
          permissions: state.permissions,
          setPermissions: state.setPermissions,
          capabilities: props.capabilities,
          ensureCatalog: props.ensureCatalog,
        }}
      />
      <DangerSection ctx={ctx} onClose={props.onClose} />
    </div>
  );
}

export function EditAccountDrawer(props: EditAccountDrawerProps) {
  const { accountId, open, labels, adapter, onClose, onChanged } = props;
  const state = useAccountDetail(props);
  const { detail, loading, loadFailed, loadDetail, permissions } = state;
  const [busy, setBusy] = useState<string | null>(null);
  const emailInputId = useId();
  const access = computeEditDrawerAccess({ ...props, detail });
  const { formDisabled, effectiveBaseline } = access;

  async function runMutation(key: string, action: () => Promise<void>, success: string, failure: string) {
    // formDisabled ≡ !canManage || targetReadOnly
    if (formDisabled || !accountId) return;
    setBusy(key);
    try {
      await action();
      toast.success(success);
      await loadDetail({ silent: true });
      await onChanged();
    } catch (error) {
      if (key === "permissions" && isVersionConflictError(error)) {
        toast.error(labels.grantsConflict);
        // Refresh detail first (loadDetail clears the banner), then re-show conflict.
        await loadDetail({ silent: true });
        state.setGrantsConflict(true);
        return;
      }
      toast.error(failure);
    } finally {
      setBusy(null);
    }
  }

  const footer: ReactNode = (
    <Space wrap>
      {access.showSavePermissions ? (
        <Button
          variant="primary"
          disabled={formDisabled}
          busy={busy === "permissions"}
          testId={`${props.testId}-save-permissions`}
          onClick={() => {
            if (!detail || formDisabled) return;
            void runMutation(
              "permissions",
              async () => {
                await adapter.setPermissions(detail.id, {
                  permissions: stripBaselinePermissions(permissions, effectiveBaseline),
                  expectedVersion: detail.localGrantsVersion,
                });
              },
              labels.permissionsSuccess,
              labels.permissionsFailed,
            );
          }}
        >
          {labels.savePermissions}
        </Button>
      ) : null}
      <Button variant="outline" onClick={onClose}>{labels.close}</Button>
    </Space>
  );

  function renderBody(): ReactNode {
    if (loading) return <Skeleton active paragraph={{ rows: 6 }} title={false} />;
    if (loadFailed || !detail) {
      return (
        <InlineNotice
          tone="error"
          message={labels.loadFailed}
          actionLabel={labels.retry}
          onAction={() => void loadDetail()}
          testId={`${props.testId}-detail-failed`}
        />
      );
    }
    const ctx: DrawerSectionContext = {
      detail,
      labels,
      adapter,
      busy,
      formDisabled,
      selfDangerLocked: access.selfDangerLocked,
      testId: props.testId,
      run: (key, action, success, failure) => void runMutation(key, action, success, failure),
    };
    return <EditDrawerContent ctx={ctx} props={props} state={state} access={access} emailInputId={emailInputId} />;
  }

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        size={560}
        title={labels.editTitle}
        destroyOnHidden
        footer={footer}
        styles={{ section: { overflow: "hidden" } }}
        drawerRender={(node) => renderDrawerWithTestId(node, props.testId)}
      >
        {renderBody()}
      </Drawer>

      <PasswordReceiptModal
        open={Boolean(state.receiptPassword)}
        password={state.receiptPassword}
        labels={labels}
        onClose={() => state.setReceiptPassword(null)}
        testId={props.testId}
      />
    </>
  );
}
