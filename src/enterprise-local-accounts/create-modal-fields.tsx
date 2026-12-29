"use client";

import { DatePicker, Form, Input, Switch } from "antd";
import dayjs from "dayjs";
import { inputAutoComplete } from "../autocomplete-default";
import { PasswordWithGenerator } from "./password-fields";
import type { EnterpriseLocalAccountsLabels } from "./types";
import { usePopupEscape } from "../primitives/use-popup-escape";

/** 用户名/邮箱 + 初始密码/首次登录改密。 */
export function CreateCredentialFields({
  labels,
  canManage,
  testId,
}: {
  labels: EnterpriseLocalAccountsLabels;
  canManage: boolean;
  testId: string;
}) {
  return (
    <>
      <div className="grid grid-cols-1 gap-x-5 ws-sm:grid-cols-2">
        <Form.Item
          name="username"
          label={labels.username}
          rules={[{ required: true, message: labels.usernameRequired }]}
        >
          <Input data-test-id={`${testId}-create-username`} autoComplete={inputAutoComplete(undefined, undefined)} />
        </Form.Item>
        <Form.Item name="email" label={labels.email}>
          <Input data-test-id={`${testId}-create-email`} autoComplete={inputAutoComplete(undefined, undefined)} />
        </Form.Item>
      </div>

      <div className="grid grid-cols-1 gap-x-5 ws-sm:grid-cols-2">
        <Form.Item
          name="password"
          label={labels.password}
          required
          rules={[{ required: true, message: labels.passwordRequired }]}
        >
          <PasswordWithGenerator labels={labels} disabled={!canManage} testId={`${testId}-create`} />
        </Form.Item>
        <Form.Item
          name="mustChangePassword"
          label={labels.mustChangePasswordFirstLogin}
          valuePropName="checked"
        >
          <Switch data-test-id={`${testId}-create-must-change`} />
        </Form.Item>
      </div>
    </>
  );
}

/** 仅超管可见:管理员开关 + 有效期(管理员不可设有效期)。 */
export function CreateSuperadminFields({
  labels,
  isAdmin,
  testId,
}: {
  labels: EnterpriseLocalAccountsLabels;
  isAdmin: boolean;
  testId: string;
}) {
  // 日历面板进 Esc 层栈:Esc 先收面板,不连带关掉新建弹窗(否则表单被清空)。
  const pickerEscape = usePopupEscape({});
  return (
    <div className="grid grid-cols-1 gap-x-5 ws-sm:grid-cols-2">
      <Form.Item
        name="isAdmin"
        label={labels.isAdmin}
        valuePropName="checked"
        tooltip={labels.isAdminHint}
      >
        <Switch data-test-id={`${testId}-create-is-admin`} />
      </Form.Item>
      <Form.Item name="expiresAt" label={labels.expiresAt} tooltip={labels.expiresAtHint}>
        <DatePicker
          {...pickerEscape}
          showTime
          allowClear
          style={{ width: "100%" }}
          disabled={isAdmin}
          disabledDate={(current) => Boolean(current && current.isBefore(dayjs().startOf("day")))}
          placeholder={labels.expiresAtPermanent}
          data-test-id={`${testId}-create-expires-at`}
        />
      </Form.Item>
    </div>
  );
}
