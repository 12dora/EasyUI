"use client";

import type { ReactNode } from "react";
import { AppShell, type AppShellProps } from "../shell/AppShell";

export type EnterpriseAppFrameProps = Omit<AppShellProps, "footer"> & {
  /** Required on purpose — every enterprise host pins a footer inside the app frame. */
  footer: ReactNode;
  /**
   * The global footer switch (设置 → 外观), usually
   * `resolveEnterpriseShowFooter(settings)`. `false` renders neither the md+
   * footer (end of the main scroll content) nor the phone `drawerFooter`, and no
   * wrapper for either. Default `true`.
   */
  showFooter?: boolean;
};

/**
 * Authenticated application frame for enterprise hosts.
 *
 * It is `AppShell` with `footer` promoted from optional to required. `AppShell`
 * keeps the optional prop for frames that deliberately omit one (such as custom
 * fixed admin frames); every host that composes the standard shell must
 * use this frame instead, so "the footer is missing in this app" cannot happen
 * again by omission. Turning the footer off is an explicit `showFooter={false}`,
 * never a missing prop.
 *
 * 动效档位同 AppShell:默认渲染一层 `<MotionPolicy>`(`motionLevel` 省略时沿用宿主外层 Policy)。
 */
export function EnterpriseAppFrame({ footer, drawerFooter, showFooter = true, ...props }: EnterpriseAppFrameProps) {
  return (
    <AppShell
      {...props}
      footer={showFooter ? footer : undefined}
      drawerFooter={showFooter ? drawerFooter : undefined}
    />
  );
}
