import { Form } from "antd";
import type { ReactNode } from "react";

import { EasyAntdProviderZh } from "./provider-zh";

/** 整表禁用的真实 antd Form(勾选类 / 文件字段的 behavior 测试共用)。 */
export function DisabledForm({ children }: { children: ReactNode }) {
  return (
    <EasyAntdProviderZh layer={false}>
      <Form name="disabled-form" disabled>
        {children}
      </Form>
    </EasyAntdProviderZh>
  );
}
