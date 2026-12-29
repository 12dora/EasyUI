"use client";

import { Checkbox } from "@easy-enterprise/ui";
import { PermissionProvider } from "@easy-enterprise/ui/permission";
import { useState } from "react";

import { Demo } from "../demo";
import { GuardedButtonGrid, GuardedLinkGrid } from "./permission-parts";

const CODES = [
  { code: "customer.edit", label: "customer.edit(编辑客户)" },
  { code: "customer.delete", label: "customer.delete(删除客户)" },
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
      <Demo title="当前用户权限码" description="服务端 allowed_actions 优先于客户端权限码;客户端判断只是体验层,鉴权以服务端为准。">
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
        <Demo title="GuardedButton" description="服务端拒绝 → 置灰并在点击时提示原因(未给原因用 Provider 的 labels.actionDenied,默认「当前不可用」;deniedReason 只用于客户端权限码判否);缺 key → 隐藏。">
          <GuardedButtonGrid />
        </Demo>
        <Demo title="GuardedLink" description="置灰链接仍可聚焦,点击或回车提示原因,不跳转。">
          <GuardedLinkGrid />
        </Demo>
      </PermissionProvider>
    </div>
  );
}
