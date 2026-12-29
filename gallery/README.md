# EasyUI 组件陈列站

独立于宿主的组件陈列与浏览器回归环境。页面用与宿主相同的导入路径(`@easy-enterprise/ui`、`/antd`、`/table` …),直接编译仓库 `src/`,改源码即热更新。

## 常用命令(在 `gallery/` 下)

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 开发服务器 http://127.0.0.1:5177 |
| `pnpm build` | 构建到 `dist/`(静态站,`base: ./`,hash 路由) |
| `pnpm test --project=alignment` | 几何巡检:卡片行 / 列表 / 分栏对齐、控件等高与尺寸档、页头间距、无横向滚动 |
| `pnpm test --project=visual` | 整页截图比对(仅本机;字体随系统而变) |

Playwright 的 webServer 本机先 `pnpm build` 再 `vite preview`(CI 只预览，构建由前序步骤完成);非 CI 时 5177 上已有的服务(如 `pnpm dev`)会被直接复用。浏览器使用本机缓存的 Playwright 1.63.0 Chromium。截图基线在 `tests/__screenshots__/<platform>/`,有意改版后用 `--update-snapshots` 更新并人工核对。

## 路由与舞台

- 默认首屏为 `#/showcase`(示例应用);其余页面为 `#/<页面 id>`,可带查询参数,如 `#/card?break=footer`(卡片页反例:页脚缺 `mt-auto`,巡检必须报 `card-row-footer`)。
- 左侧导航按用途分为 11 组(概览 / 应用外壳 / 布局 / 表单 / 表格 / 数据展示 / 图表 / 反馈 / 文档与文件 / 企业功能 / 基础),使用库的 `Disclosure` 折叠,初次仅展开当前页所在组,搜索时展开全部匹配组。
- 仅面向维护者的页面在注册表标 `maintainer: true`:默认不出现在导航、手机选择器与搜索中,直链仍可打开;在地址加上 `?dev=1` 后(本次访问内记在 `sessionStorage`)在导航与搜索中显示。
- 巡检视口矩阵 6 档(`ALIGNMENT_VIEWPORTS`,来自 `@easy-enterprise/ui/testing/playwright`):1440、1024 窄轨、1024 钉住侧栏、720、600 触屏、390。每档带 `audits`(`"full"` | `"core"`)、`touch`、`sidebar`;`collectAlignmentViolations(page, { audits })` 按档跑全部或核心不变量,截图只取 `audits === "full"` 的档。手机判定 `PHONE_MAX_WIDTH_PX` = 767。
- 工具栏「手机 390」把舞台固定为 390px 宽;舞台是工作区容器(`easy-workspace`),`ws-*` 变体按舞台宽度生效。

## 新增页面

1. 新建 `src/pages/<id>.tsx`,默认导出页面组件;用 `src/demo.tsx` 的 `Demo` / `Variant` / `StateGrid` 排版,覆盖默认、各变体、空 / 加载 / 错误、长文本、尺寸。
2. 在 `src/registry.ts` 的 `GALLERY_PAGES` 加一项(同组内按 id 字母序):填写 `title`(≤ 10 字,无代码)、`summary`(一句话概述,≤ 25 字)、可选 `doc`(有对应文档章节时写仓库相对路径或 `#锚点`,默认指向 `docs/COMPONENTS.md`)与 `covers`(本页演示的导出名)。
3. 不需要陈列的组件写进 `GALLERY_EXEMPT` 并注明原因。

`src/coverage.test.ts`(随仓库根 vitest 运行)核对 `api-surface.json` 里每个组件导出都有陈列页;`src/demo-copy.test.ts` 核对注册表与页面演示文案字数、单句与去代码化要求。
