"use client";

import { Checkbox } from "@easy-enterprise/ui";
import { PermissionProvider } from "@easy-enterprise/ui/permission";
import { useState } from "react";

import { Demo } from "../demo";
import { GuardedButtonGrid, GuardedLinkGrid } from "./permission-parts";

const CODES = [
  { code: "customer.edit", label: "编辑客户" },
  { code: "customer.delete", label: "删除客户" },
] as const;

function useGrantedCodes() {
  const [granted, setGranted] = useState<ReadonlySet<string>>(() => new Set(["customer.edit"]));
  const toggle = (code: string, on: boolean) =>
    setGranted((previous) => {
      const next = new Set(previous);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });
  return { granted, toggle };
}

export default function PermissionPage() {
  const { granted, toggle } = useGrantedCodes();
  return (
    <div data-gallery-page="permission" className="flex flex-col gap-8">
      <Demo title="模拟权限" description="勾选权限码以观察下方按钮与链接状态。">
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {CODES.map((item) => (
            <Checkbox
              key={item.code}
              label={item.label}
              checked={granted.has(item.code)}
              onChange={(event) => toggle(item.code, event.target.checked)}
            />
          ))}
        </div>
      </Demo>
      <PermissionProvider has={(code) => granted.has(code)} deniedReason="无此操作权限,请联系管理员">
        <Demo title="权限按钮" description="无权限时可置灰提示或隐藏。">
          <GuardedButtonGrid />
        </Demo>
        <Demo title="权限链接">
          <GuardedLinkGrid />
        </Demo>
      </PermissionProvider>
    </div>
  );
}
