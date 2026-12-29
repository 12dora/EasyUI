import type { Dayjs } from "dayjs";
import { stripBaselinePermissions } from "./grants";
import { mapCreateExpiresAt } from "./serialize";
import type { CreateLocalAccountInput, LocalGrant } from "./types";

/** 新建账户表单的字段值(antd Form store)。 */
export type CreateAccountFormValues = {
  username: string;
  email?: string;
  password: string;
  mustChangePassword: boolean;
  isAdmin: boolean;
  permissions: LocalGrant[];
  expiresAt?: Dayjs | null;
};

/** antd validateFields 抛出的校验失败(带 errorFields),不是提交失败。 */
export function isFormValidationError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "errorFields" in error);
}

/** 超管勾选管理员时不带权限,否则剔除基线权限后提交。 */
function resolveCreatePermissions(
  values: CreateAccountFormValues,
  isLocalSuperadmin: boolean,
  baselinePermissions: readonly string[],
): LocalGrant[] {
  if (values.isAdmin && isLocalSuperadmin) return [];
  return stripBaselinePermissions(values.permissions ?? [], baselinePermissions);
}

/** 表单值 → 创建请求体(口径与原 handleOk 内联逻辑一致)。 */
export function buildCreateAccountInput(
  values: CreateAccountFormValues,
  isLocalSuperadmin: boolean,
  baselinePermissions: readonly string[],
): CreateLocalAccountInput {
  const input: CreateLocalAccountInput = {
    username: values.username.trim(),
    email: values.email?.trim() || null,
    password: values.password,
    mustChangePassword: values.mustChangePassword !== false,
    isAdmin: isLocalSuperadmin ? Boolean(values.isAdmin) : false,
    permissions: resolveCreatePermissions(values, isLocalSuperadmin, baselinePermissions),
  };
  // Superadmin rows cannot carry expiresAt (backend 422); never send when isAdmin.
  // Dayjs → timezone-aware ISO via mapCreateExpiresAt (omit when empty/permanent).
  if (isLocalSuperadmin && !values.isAdmin) {
    Object.assign(input, mapCreateExpiresAt(values.expiresAt));
  }
  return input;
}
