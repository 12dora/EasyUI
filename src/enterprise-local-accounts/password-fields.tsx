"use client";

import { Button, Input, Modal, Space, Typography } from "antd";
import { useEffect, useState } from "react";
import { toast } from "../toast";
import { Icon } from "../icons/icon";
import { copyText } from "../primitives/copy-text";
import { HoverCard } from "../primitives/hover-card";
import { generatePolicyPassword } from "./password";
import type { EnterpriseLocalAccountsLabels } from "./types";

function GenerateIcon() {
  return <Icon glyph="refresh" size={14} />;
}

function CopyIcon() {
  return <Icon glyph="copy" size={14} />;
}

async function copyToClipboard(value: string, labels: EnterpriseLocalAccountsLabels) {
  if (await copyText(value)) toast.success(labels.passwordCopied);
  else toast.error(labels.copyFailed);
}

export function PasswordWithGenerator({
  value,
  onChange,
  labels,
  disabled,
  testId,
}: {
  value?: string;
  onChange?: (next: string) => void;
  labels: EnterpriseLocalAccountsLabels;
  disabled?: boolean;
  testId: string;
}) {
  const current = value ?? "";
  const setValue = (next: string) => onChange?.(next);
  return (
    <Space.Compact style={{ width: "100%" }}>
      <Input.Password
        value={current}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled}
        autoComplete="new-password"
        data-test-id={`${testId}-password-input`}
      />
      <HoverCard content={labels.generatePassword} placement="top">
        <Button
          disabled={disabled}
          aria-label={labels.generatePassword}
          icon={<GenerateIcon />}
          data-test-id={`${testId}-generate-password`}
          onClick={() => setValue(generatePolicyPassword())}
        />
      </HoverCard>
      <HoverCard content={labels.copyPassword} placement="top">
        <Button
          disabled={disabled || !current}
          aria-label={labels.copyPassword}
          icon={<CopyIcon />}
          data-test-id={`${testId}-copy-password`}
          onClick={() => void copyToClipboard(current, labels)}
        />
      </HoverCard>
    </Space.Compact>
  );
}

/**
 * Dedicated one-time password handoff after create/reset SUCCESS.
 * Holds the password in local state and clears it on close / unmount so the
 * plaintext does not remain in the React tree after the flow ends.
 */
export function PasswordReceiptModal({
  open,
  password,
  labels,
  onClose,
  testId,
}: {
  open: boolean;
  password: string | null;
  labels: EnterpriseLocalAccountsLabels;
  onClose: () => void;
  /** 页面 testId:弹窗 `${testId}-password-receipt`,子部件 `-confirm` / `-value` / `-copy`。 */
  testId: string;
}) {
  const [heldPassword, setHeldPassword] = useState<string | null>(null);

  useEffect(() => {
    if (open && password) {
      setHeldPassword(password);
      return;
    }
    if (!open) {
      setHeldPassword(null);
    }
  }, [open, password]);

  useEffect(() => {
    return () => {
      setHeldPassword(null);
    };
  }, []);

  function handleClose() {
    setHeldPassword(null);
    onClose();
  }

  const shown = open && Boolean(heldPassword);

  return (
    <Modal
      open={shown}
      title={labels.passwordReceiptTitle}
      onCancel={handleClose}
      footer={
        <Button type="primary" data-test-id={`${testId}-password-receipt-confirm`} onClick={handleClose}>
          {labels.passwordReceiptConfirm}
        </Button>
      }
      destroyOnHidden
      closable={false}
      mask={{ closable: false }}
      keyboard={false}
      modalRender={(node) => <div data-test-id={`${testId}-password-receipt`}>{node}</div>}
    >
      <Typography.Paragraph>{labels.passwordReceiptHint}</Typography.Paragraph>
      <Space.Compact style={{ width: "100%" }}>
        <Input.Password
          value={heldPassword ?? ""}
          readOnly
          autoComplete="new-password"
          data-test-id={`${testId}-password-receipt-value`}
        />
        <Button
          data-test-id={`${testId}-password-receipt-copy`}
          onClick={() => {
            if (heldPassword) void copyToClipboard(heldPassword, labels);
          }}
        >
          {labels.copyPassword}
        </Button>
      </Space.Compact>
    </Modal>
  );
}
