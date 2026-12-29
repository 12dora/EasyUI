"use client";

import { Input, type FormInstance } from "antd";
import type { Dayjs } from "dayjs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Form } from "../antd/form-store";
import { Button } from "../primitives/button";
import { Dialog } from "../primitives/dialog";
import { FieldLabel } from "../primitives/field-label";
import { resolveUiLocale } from "../label-locale";
import { toast } from "../toast";
import { buildCreateAccountInput, isFormValidationError, type CreateAccountFormValues } from "./create-modal-input";
import { CreateCredentialFields, CreateSuperadminFields } from "./create-modal-fields";
import { PermissionPicker } from "./permission-picker";
import { stripBaselinePermissions } from "./grants";
import type {
  CreateLocalAccountInput,
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsLabels,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
} from "./types";

const CREATE_FORM_DEFAULTS = {
  username: "",
  email: "",
  password: "",
  mustChangePassword: true,
  isAdmin: false,
  permissions: [] as LocalGrant[],
  expiresAt: null as Dayjs | null,
};

/** 标签走库的 `FieldLabel`:必填星号在文案**之前**,与 FormField 标签同一外观。 */
function renderRequiredMark(label: ReactNode, info: { required: boolean }): ReactNode {
  return <FieldLabel required={info.required}>{label}</FieldLabel>;
}

/** 只在打开 / 关闭的切换时重置表单;打开时预取权限目录。 */
function useCreateFormLifecycle(
  form: FormInstance<CreateAccountFormValues>,
  open: boolean,
  ensureCatalog: () => Promise<readonly LocalAccountsPermissionCatalogItem[]>,
) {
  // Reset only on open/close *transitions* — never when catalog state settles
  // (ensureCatalog identity used to change and wipe in-progress input).
  const prevOpenRef = useRef(false);
  const ensureCatalogRef = useRef(ensureCatalog);
  ensureCatalogRef.current = ensureCatalog;

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (open && !wasOpen) {
      void ensureCatalogRef.current();
      form.resetFields();
      form.setFieldsValue(CREATE_FORM_DEFAULTS);
      return;
    }

    if (!open && wasOpen) {
      // Scrub plaintext password from the antd Form store immediately on close.
      form.resetFields();
    }
  }, [form, open]);
}

export function CreateAccountModal({
  open,
  canManage,
  isLocalSuperadmin,
  labels,
  locale,
  catalog,
  catalogFailed,
  catalogLoading,
  baselinePermissions,
  ensureCatalog,
  adapter,
  onClose,
  onSubmit,
  testId,
}: {
  open: boolean;
  canManage: boolean;
  isLocalSuperadmin: boolean;
  labels: EnterpriseLocalAccountsLabels;
  locale: string;
  catalog: readonly LocalAccountsPermissionCatalogItem[];
  catalogFailed: boolean;
  catalogLoading: boolean;
  baselinePermissions: readonly string[];
  ensureCatalog: () => Promise<readonly LocalAccountsPermissionCatalogItem[]>;
  adapter: EnterpriseLocalAccountsAdapter;
  onClose: () => void;
  /** Returns the submitted password so the parent can show the receipt modal. */
  onSubmit: (input: CreateLocalAccountInput) => Promise<void>;
  /** 页面 testId:弹窗 `${testId}-create-modal`,字段 `${testId}-create-*`,提交 `${testId}-create-submit`。 */
  testId: string;
}) {
  const [form] = Form.useForm<CreateAccountFormValues>();
  const [submitting, setSubmitting] = useState(false);
  const isAdmin = Form.useWatch("isAdmin", form) ?? false;
  const selectedPermissions = Form.useWatch("permissions", form) ?? [];

  useCreateFormLifecycle(form, open, ensureCatalog);

  function handleClose() {
    form.resetFields();
    onClose();
  }

  async function handleOk() {
    if (!canManage) return;
    try {
      const values = await form.validateFields();
      if (!values.password?.trim()) {
        form.setFields([{ name: "password", errors: [labels.passwordRequired] }]);
        return;
      }
      setSubmitting(true);
      await onSubmit(buildCreateAccountInput(values, isLocalSuperadmin, baselinePermissions));
      // Success path closes the modal via parent; scrub form store now so the
      // password does not linger between receipt handoff and unmount.
      form.resetFields();
    } catch (error) {
      if (isFormValidationError(error)) return;
      toast.error(labels.createFailed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    // 库 Dialog:提交中 `busy` 锁住 Esc / 遮罩 / ×,提交按钮转圈并保留焦点。
    <Dialog
      open={open}
      title={labels.createTitle}
      onClose={handleClose}
      busy={submitting}
      size="lg"
      locale={resolveUiLocale(locale)}
      testId={`${testId}-create-modal`}
      footer={
        <>
          <Button variant="ghost" onClick={handleClose} disabled={submitting} testId={`${testId}-create-cancel`}>
            {labels.cancel}
          </Button>
          <Button variant="primary" busy={submitting} disabled={!canManage} onClick={() => void handleOk()} testId={`${testId}-create-submit`}>
            {labels.save}
          </Button>
        </>
      }
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark={renderRequiredMark}
        initialValues={{ mustChangePassword: true, isAdmin: false, permissions: [], expiresAt: null }}
        disabled={!canManage}
        className="pt-1"
      >
        <CreateCredentialFields labels={labels} canManage={canManage} testId={testId} />

        {isLocalSuperadmin ? <CreateSuperadminFields labels={labels} isAdmin={isAdmin} testId={testId} /> : null}

        <Form.Item name="permissions" hidden>
          <Input />
        </Form.Item>
        <PermissionPicker
          labels={labels}
          locale={locale}
          catalog={catalog}
          catalogFailed={catalogFailed}
          catalogLoading={catalogLoading}
          baselinePermissions={baselinePermissions}
          value={selectedPermissions}
          onChange={(next) => form.setFieldValue("permissions", stripBaselinePermissions(next, baselinePermissions))}
          disabled={!canManage || (isAdmin && isLocalSuperadmin)}
          adminLocked={isAdmin && isLocalSuperadmin}
          isLocalSuperadmin={isLocalSuperadmin}
          onRetryCatalog={() => void ensureCatalog()}
          adapter={adapter}
          showCopyFrom={canManage && !(isAdmin && isLocalSuperadmin)}
          testId={testId}
        />
      </Form>
    </Dialog>
  );
}
