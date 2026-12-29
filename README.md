# EasyUI(`@easy-enterprise/ui`)

面向企业内部应用的 React 组件与界面库:提供设计令牌、应用外壳、页面模板、表单与表格套件,以及登录、会话、设置等企业通用界面。基于 React 19 + TypeScript,样式采用 Tailwind v4 与 `src/theme.css` 令牌。当前处于 0.x 阶段,次版本号可能包含破坏性变更(附升级步骤,见 [`CHANGELOG.md`](CHANGELOG.md))。

## 宿主如何使用

以版本化 tarball(`easy-enterprise-ui-X.Y.Z.tgz`)分发,放进宿主 `frontend/vendor/`,用 `file:` 依赖安装;不发布到 registry,包内是 TypeScript 源码,宿主用 `transpilePackages` 编译。安装、升级、Tailwind `@source`、`easyui-doctor` 与 `easyui-codemod` 见 [`docs/DISTRIBUTION.md`](docs/DISTRIBUTION.md)。

页面编写规则(随包发布,给开发者与 AI agent):[`UI-RULES.md`](UI-RULES.md)。

## Peer 依赖

- 必需:`react` / `react-dom` ≥ 19、`motion` ≥ 12。
- 可选:`antd` ^6.5.2(用于 `./table` 及其子路径、`./antd`、`./enterprise/authorization`、`./enterprise-local-accounts`、`./enterprise-usage`、`./ai-assistant`、`./upload/preview`、`./watermark/react`、`./watermark/settings`、`./next/antd`、`./testing/vitest-env` 等入口;宿主固定 `6.5.2`)、`@ant-design/cssinjs`、`@tiptap/*`(仅 `./rich-text`)、`next` ≥ 16(仅 `./next`、`./next/antd`)。
- 门禁:`eslint` ≥ 9、`typescript` ≥ 5(`easyui-check-smells` 与 `eslint-smells` 片段使用)。

`dayjs`、`qrcode`、`@rc-component/form`、`react-easy-crop`、`react-hotkeys-hook` 随包安装,只被用到它们的入口按需加载。

## 入口

公共入口以 `package.json` 的 `exports` 为准,各入口的导出名见 [`api-surface.json`](api-surface.json)。根入口重新导出布局 / 外壳 / 企业面 / 数据 / 模板;`./antd` / `./table` / `./charts` 与重界面只走子路径(见 [`docs/COMPONENTS.md`](docs/COMPONENTS.md))。新代码按名字使用最具体的子路径入口。

边界:`src/` 不 import 宿主代码(不含 `@/…`、`next/…`,`src/next` 除外)。

## 在本仓库开发

```bash
pnpm install
pnpm gates:changed   # 开发内循环:只查改动文件
bash scripts/gates.sh --failed    # 修完后只重跑上次失败的测试文件(可再跑 gates:changed 补受影响的)
pnpm gates           # 发版前 / CI 全量:smells、api:check、typecheck、vitest 并行
pnpm gallery:dev     # 组件陈列站,http://127.0.0.1:5177
pnpm release:pack    # 打包并验收,产物在 dist-pack/
```

其他脚本:`pnpm lint`(坏味道棘轮)、`pnpm typecheck`、`pnpm api:surface` / `pnpm api:check`(公共 API 快照)、`pnpm pack:check`、`pnpm bundle:check`。陈列站与浏览器回归见 [`gallery/README.md`](gallery/README.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [`UI-RULES.md`](UI-RULES.md) | 页面编写规则与对应的 lint / 巡检 |
| [`docs/COMPONENTS.md`](docs/COMPONENTS.md) | 组件参考 |
| [`docs/DESIGN-SPEC.md`](docs/DESIGN-SPEC.md) | 令牌、尺寸、分层、手机与钉钉、组件契约 |
| [`docs/DISTRIBUTION.md`](docs/DISTRIBUTION.md) | 发布、宿主安装与升级、doctor / codemod |
| [`docs/GATES.md`](docs/GATES.md) | 坏味道门禁、eslint 插件规则、CI 与本地门禁 |
| [`docs/testing.md`](docs/testing.md) | `./testing` 与 Playwright 几何巡检 |
| [`docs/enterprise.md`](docs/enterprise.md) | 企业界面:会话、登录、登出、设置、权限引导、公共区 |
| [`docs/permission.md`](docs/permission.md) | `./permission` 权限感知按钮与链接 |
| [`docs/APPEARANCE.md`](docs/APPEARANCE.md) | 主题、主色、密度与首屏脚本 |
| [`docs/WORKSPACE.md`](docs/WORKSPACE.md)、[`docs/COMPACT.md`](docs/COMPACT.md) | 工作区外框、紧凑外壳 |
| [`docs/NEXT.md`](docs/NEXT.md)、[`docs/DINGTALK.md`](docs/DINGTALK.md)、[`docs/DINGTALK-DEVICE-CHECKLIST.md`](docs/DINGTALK-DEVICE-CHECKLIST.md) | Next 适配、钉钉 H5、真机检查表 |
| [`docs/CHARTS.md`](docs/CHARTS.md)、[`docs/PDF.md`](docs/PDF.md)、[`docs/READER.md`](docs/READER.md)、[`docs/WATERMARK.md`](docs/WATERMARK.md) | 图表、PDF 预览、阅读器、水印 |
| [`CHANGELOG.md`](CHANGELOG.md) | 更新记录 |

## 许可证

[Apache License 2.0](LICENSE)。
