"use client";

import dayjs, { type Dayjs } from "dayjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeDetailGrants } from "./grants";
import type {
  EnterpriseLocalAccountsAdapter,
  LocalAccountDetail,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
} from "./types";

/** 详情 → 可编辑字段初值(邮箱空串兜底、有效期转 Dayjs)。 */
function toEditableFields(next: LocalAccountDetail): { email: string; expiresAt: Dayjs | null } {
  return {
    email: next.email ?? "",
    expiresAt: next.expiresAt ? dayjs(next.expiresAt) : null,
  };
}

/** 编辑抽屉的账户详情加载与可编辑字段状态(从 EditAccountDrawer 拆出,行为不变)。 */
export function useAccountDetail({
  accountId,
  open,
  adapter,
  baselinePermissions,
  ensureCatalog,
}: {
  accountId: string | null;
  open: boolean;
  adapter: EnterpriseLocalAccountsAdapter;
  baselinePermissions: readonly string[];
  ensureCatalog: () => Promise<readonly LocalAccountsPermissionCatalogItem[]>;
}) {
  const [detail, setDetail] = useState<LocalAccountDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [email, setEmail] = useState("");
  const [permissions, setPermissions] = useState<LocalGrant[]>([]);
  const [expiresAt, setExpiresAt] = useState<Dayjs | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetMustChange, setResetMustChange] = useState(true);
  const [grantsConflict, setGrantsConflict] = useState(false);
  const [receiptPassword, setReceiptPassword] = useState<string | null>(null);

  // 请求代际号:快速关闭/切换账户时,旧的在途响应一律作废,防止串号覆盖新账户。
  const loadSeqRef = useRef(0);
  // 抽屉当前目标账户:陈旧闭包(如 A 账户的慢速变更完成后回调 loadDetail)不得
  // 为已切换/已关闭的目标发起新一轮加载——代际号只挡"旧响应",挡不住"旧闭包发新请求"。
  const currentTargetRef = useRef<string | null>(null);

  // silent:变更后的静默刷新——不进 loading 骨架屏,内容原地更新,避免整个抽屉闪一下。
  const loadDetail = useCallback(async (options?: { silent?: boolean }) => {
    if (!accountId || currentTargetRef.current !== accountId) return;
    const seq = ++loadSeqRef.current;
    const isStale = () => seq !== loadSeqRef.current || currentTargetRef.current !== accountId;
    if (!options?.silent) setLoading(true);
    setLoadFailed(false);
    setGrantsConflict(false);
    try {
      // 打开速度关键路径:目录与账户详情并行拉取(此前串行,叠加两轮网络往返)。
      const [next] = await Promise.all([adapter.getAccount(accountId), ensureCatalog()]);
      if (isStale()) return;
      const fields = toEditableFields(next);
      setDetail(next);
      setEmail(fields.email);
      setPermissions(normalizeDetailGrants(next, baselinePermissions));
      setExpiresAt(fields.expiresAt);
      setResetPassword("");
      setResetMustChange(true);
    } catch {
      if (isStale()) return;
      setLoadFailed(true);
      setDetail(null);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [accountId, adapter, baselinePermissions, ensureCatalog]);

  useEffect(() => {
    if (!open || !accountId) {
      currentTargetRef.current = null;
      loadSeqRef.current += 1;
      setDetail(null);
      setReceiptPassword(null);
      setResetPassword("");
      setResetMustChange(true);
      return;
    }
    currentTargetRef.current = accountId;
    void loadDetail();
  }, [accountId, loadDetail, open]);

  return {
    detail, loading, loadFailed, loadDetail,
    email, setEmail, permissions, setPermissions, expiresAt, setExpiresAt,
    resetPassword, setResetPassword, resetMustChange, setResetMustChange,
    grantsConflict, setGrantsConflict, receiptPassword, setReceiptPassword,
  };
}
