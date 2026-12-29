# EasyUI

面向企业后台的 React 组件库，提供应用外壳、数据表格、表单、图表、登录与权限界面和页面模板，适用于 CRM、ERP、OA 等管理系统。

基于 React 19、TypeScript、Tailwind CSS v4 和 Ant Design 6。

[在线演示](https://12dora.github.io/EasyUI/) · [组件文档](docs/COMPONENTS.md) · [更新记录](CHANGELOG.md) · [English](#english)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.png">
  <img src="docs/images/overview-light.png" alt="EasyUI 企业后台示例：侧栏导航、指标卡、趋势图、待办与合同表格">
</picture>

## 功能

| 模块 | 内容 |
| --- | --- |
| 应用外壳 | 侧栏、顶栏、手机导航、页头、面包屑、通知中心 |
| 页面模板 | 列表页、详情页、工作台、设置页、表单页 |
| 数据表格 | 服务端与本地表格、可编辑表格、树形展开、列设置、筛选、合计、手机卡片 |
| 表单 | 等宽列栅格、分步表单、实体选择、地区与地址、富文本、附件 |
| 图表 | 折线、柱状、条形、环形、组合图、热力格、指标卡 |
| 企业功能 | 登录与会话、账号安全、权限控件、公司日历、使用统计、明水印与隐水印 |
| 文档与文件 | PDF 预览、长文阅读、文件浏览、打印、导出 |
| 外观 | 浅色与深色、主题色、表格密度、中英文界面 |
| 移动端 | 响应式布局、触屏操作、钉钉 H5 适配 |
| 质量工具 | ESLint 规则、代码门禁、Playwright 布局检查、升级脚本 |

## 界面

| 数据表格 | 表单 |
| --- | --- |
| ![React 数据表格：筛选、排序、合计与分页](docs/images/table.png) | ![React 企业表单：分组与多列布局](docs/images/form.png) |

| 图表 | 公司日历 |
| --- | --- |
| ![React 图表：折线、柱状、条形与环形图](docs/images/charts.png) | ![公司日历：全年放假与调休安排](docs/images/calendar.png) |

<table>
  <tr><th width="72%">智能识别</th><th width="28%">手机</th></tr>
  <tr>
    <td><img src="docs/images/ai-assistant.png" alt="智能识别：从邮件提取内容并逐项核对"></td>
    <td><img src="docs/images/overview-phone.png" alt="EasyUI 手机端界面"></td>
  </tr>
</table>

全部组件见[在线演示](https://12dora.github.io/EasyUI/)。

## 快速开始

以 Vite 项目为例，要求 Node.js 22 及以上。

**1. 安装**

```bash
pnpm add "github:12dora/EasyUI#v0.119.0" react react-dom motion@12 antd@6.5.2
pnpm add -D tailwindcss @tailwindcss/vite @types/node
```

在 `vite.config.ts` 中启用 `@tailwindcss/vite`。

**2. 引入样式**

```css
/* src/index.css，导入顺序不可调整 */
@import "@easy-enterprise/ui/layers.css";
@import "tailwindcss";
@import "@easy-enterprise/ui/theme.css";
@import "@easy-enterprise/ui/table.css";

@source "../node_modules/@easy-enterprise/ui/src";
```

**3. 挂载 Provider**

```tsx
// src/main.tsx
import "./index.css";
import { EasyAntdProvider } from "@easy-enterprise/ui/antd";
import { EasyUIProvider } from "@easy-enterprise/ui/core";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <EasyUIProvider locale="zh-CN">
    <EasyAntdProvider locale="zh-CN">
      <App />
    </EasyAntdProvider>
  </EasyUIProvider>,
);
```

**4. 使用组件**

```tsx
// src/App.tsx
import { Card, CardHeader } from "@easy-enterprise/ui/primitives/card";
import { ClientTable, moneyColumn } from "@easy-enterprise/ui/table";

interface Contract {
  id: string;
  customer: string;
  amount: number;
}

const CONTRACTS: Contract[] = [
  { id: "HT-2026-101", customer: "示例科技", amount: 120000 },
  { id: "HT-2026-102", customer: "星河物流", amount: 86000 },
];

export function App() {
  return (
    <Card flush>
      <CardHeader title="合同" count={CONTRACTS.length} />
      <ClientTable<Contract>
        testId="contracts"
        rowKey="id"
        rows={CONTRACTS}
        columns={[
          { title: "合同编号", dataIndex: "id" },
          { title: "客户", dataIndex: "customer" },
          moneyColumn({ title: "金额" }, { pick: (row) => row.amount, currency: "CNY" }),
        ]}
      />
    </Card>
  );
}
```

Next.js 项目见 [Next 适配](docs/NEXT.md)，离线安装与版本升级见[安装与升级](docs/DISTRIBUTION.md)。

## 依赖

- 必需：`react`、`react-dom` ≥ 19，`motion` ≥ 12，`tailwindcss` v4。
- 可选：`antd` 6.5.2（表格、表单等），`@tiptap/*`（富文本），`next` ≥ 16（Next 适配）。

完整列表见 `package.json`，公共入口与导出见 [`api-surface.json`](api-surface.json)。当前为 0.x 版本，次版本可能包含不兼容变更，升级步骤见[更新记录](CHANGELOG.md)。

## 文档

| 主题 | 文档 |
| --- | --- |
| 组件 | [组件参考](docs/COMPONENTS.md)、[图表](docs/CHARTS.md)、[PDF 预览](docs/PDF.md)、[长文阅读](docs/READER.md) |
| 设计 | [设计规范](docs/DESIGN-SPEC.md)、[页面编写规则](UI-RULES.md)、[外观](docs/APPEARANCE.md)、[工作区](docs/WORKSPACE.md)、[紧凑外壳](docs/COMPACT.md) |
| 接入 | [安装与升级](docs/DISTRIBUTION.md)、[Next](docs/NEXT.md)、[钉钉 H5](docs/DINGTALK.md)、[真机检查](docs/DINGTALK-DEVICE-CHECKLIST.md) |
| 企业功能 | [登录、会话与设置](docs/enterprise.md)、[权限](docs/permission.md)、[水印](docs/WATERMARK.md)、[使用统计](docs/USAGE.md) |
| 质量 | [代码门禁](docs/GATES.md)、[测试工具](docs/testing.md) |

## 本地开发

```bash
pnpm install
pnpm gallery:dev     # 组件演示：http://127.0.0.1:5177
pnpm gates:changed   # 检查改动
pnpm gates           # 完整检查
```

`src/` 不得引用具体应用的代码。陈列站说明见 [`gallery/README.md`](gallery/README.md)。

## 反馈

问题与建议请提交 [Issue](https://github.com/12dora/EasyUI/issues)。

## English

EasyUI is a React component library for enterprise admin panels: app shell, data tables, forms, charts, authentication and permission screens, and page templates. It is built with React 19, TypeScript, Tailwind CSS v4 and Ant Design 6, with light and dark themes, responsive layouts, and Chinese and English UI text. [Live demo](https://12dora.github.io/EasyUI/)

## 许可证

[Apache License 2.0](LICENSE)
