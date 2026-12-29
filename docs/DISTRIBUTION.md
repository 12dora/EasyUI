# 分发与升级

EasyUI 以版本化 tarball 分发:每个版本产出一个 `easy-enterprise-ui-X.Y.Z.tgz`,宿主放进 `frontend/vendor/`,用 `file:` 依赖安装。不发布到 registry,包内是 TypeScript 源码,宿主用 `transpilePackages` 编译。

`react` / `react-dom` / `motion` / `antd` 在包内只是 peer,安装后只有宿主那一份,不会出现第二份 React。

## 1. 发布(EasyUI 侧)

1. `package.json` 升版本号,`CHANGELOG.md` 补该版本章节(破坏性变更附升级步骤),合入 `main`。
2. 打标签 `vX.Y.Z`。
3. `pnpm release:pack`:先核对发版守卫(见下),再对真实 tarball 验收,通过后把 `dist-pack/easy-enterprise-ui-X.Y.Z.tgz` 留下并打印路径、`sha256`、大小。`dist-pack/` 已有同名文件时,内容一致只提示 `unchanged`,内容不同则退出 1、不覆盖。当前提交没有 `vX.Y.Z` 标签时给出警告。
4. 把 tgz 挂到该标签的 Release 附件,Release 说明写明 `sha256`。

**发版守卫**:门禁在本地运行,发版前必须通过 `pnpm gates`,因此 `pnpm release:pack` 拒绝在以下情况下打包:工作区不干净(含未跟踪文件),或 `HEAD^{tree}` 上没有全量几何巡检通过的印章(`node_modules/.cache/easyui-gates/alignment-<树哈希>.ok`)。印章只在 `alignment` 这一路通过且工作区未变化时写入,仅证明几何巡检通过,不代表其它并行检查全部通过——发版前仍须确认整次 `pnpm gates` 的退出码为 0。改完先提交,在提交后的干净树上跑 `pnpm gates`,或在提交前跑——只要提交内容与巡检时的工作区一致,树哈希就相同,印章同样有效。应急放行:`pnpm release:pack --skip-alignment-stamp`,会打印醒目警告;它只豁免印章,工作区不干净 / 取不到 git 状态照常拒绝;事后必须补跑 `pnpm gates` 并在 Release 说明里写明。`pnpm pack:check` 不受守卫影响。

`pnpm pack:check` 只验收、不保留产物(`pnpm gates` 全量包含这一步)。验收项:

- 必须有 `package.json`、`README.md`、`LICENSE`、`CHANGELOG.md`、`api-surface.json`、`src/icons/LICENSE-lucide.txt`;`exports` 与 `bin` 的每个目标都在包内;
- 包内 `.mjs` / `.css` / `src/**/*.ts(x)` 的相对引用都能在包内解析;
- 不得包含测试与测试辅助、`src/**/*.md`、`gallery/`、`docs/`、`.github/`、基线、开发配置、`node_modules/`、`*.tgz`;
- `dependencies` / `peerDependencies` 不能是 `workspace:` / `link:` / `file:`;
- 解包体积按类封顶(`scripts/pack.mjs` 的 `SIZE_BUDGETS`):`src` 运行时、`scripts` CLI、数据 JSON、随包文档(`README.md` + `UI-RULES.md` + `LICENSE`)、`CHANGELOG.md`。

包内容由 `package.json` 的 `files` 白名单决定;新增需要随包发布的目录要同步修改 `files`。`CHANGELOG.md` 只保留最近的次版本,更早章节用 `pnpm changelog:archive --write` 移到 `docs/CHANGELOG-ARCHIVE.md`(不进包)。

**同一版本号的 tgz 不覆盖重发。** 宿主 lockfile 记录的是文件 integrity,同名换内容会让宿主 `pnpm install` 报 `ERR_PNPM_TARBALL_INTEGRITY`。内容有任何变化都升版本号。

### 发版检查

- [ ] `package.json` 版本号已升。
- [ ] `CHANGELOG.md` 有该版本章节,破坏性变更写了升级步骤。
- [ ] `pnpm api:surface` 已重新生成 `api-surface.json`(`pnpm api:check` 通过)。
- [ ] 改动已提交、工作区干净;在这棵树上 `pnpm gates` 全量通过(含 bundle / pack / changelog / 几何巡检,写下发版印章)。
- [ ] `pnpm release:pack` 通过(印章核对 + tarball 验收;不要用 `--skip-alignment-stamp`),`sha256` 写进 Release 说明。

## 2. 宿主安装

1. 把 tgz 放到 `frontend/vendor/easy-enterprise-ui-X.Y.Z.tgz` 并提交(约 2.3 MiB,gzip;以 `pnpm release:pack` 输出为准,无需 LFS),`vendor/` 只保留当前一个版本。
2. 在使用它的每个 `package.json` 里写 `file:` 依赖,路径相对该 `package.json`:

   ```json
   { "dependencies": { "@easy-enterprise/ui": "file:../../vendor/easy-enterprise-ui-X.Y.Z.tgz" } }
   ```

   `frontend/apps/<app>/package.json` 用 `file:../../vendor/…`;`frontend` 根包用 `file:./vendor/…`。
3. `pnpm-workspace.yaml` 豁免发布时长检查(`file:` 包不在 npm 上,`--frozen-lockfile` 会失败):

   ```yaml
   minimumReleaseAgeExclude:
     - "@easy-enterprise/ui"
   ```
4. `pnpm install`,lockfile 记录 tgz 的 integrity。校验 `pnpm why react` 只有宿主一份、`@easy-enterprise/ui` 目录下没有自己的 `node_modules`。
5. 提供 peer:`react` / `react-dom` ≥ 19、`motion` ≥ 12;用到 `./table`、`./antd`、`./enterprise-local-accounts`、`./enterprise-usage`、`./ai-assistant`、`./upload/preview`、`./watermark/react` 时再装 `antd`(固定 `6.5.2`);用 `./rich-text` 时装 `@tiptap/*`;跑门禁需要 `eslint` ≥ 9 与 `typescript` ≥ 5。完整 peer 列表见 `package.json`。`dayjs`、`qrcode`、`@rc-component/form`、`react-easy-crop`、`react-hotkeys-hook` 随包安装;`@rc-component/form` 须与 antd 用的是同一份,升级 antd 后用 `pnpm why @rc-component/form` 确认。

升级版本:替换 `vendor/` 里的 tgz,改各 `package.json` 的 `file:` 路径,`pnpm install`,阅读 `CHANGELOG.md` 中途经版本的「破坏性变更」逐项处理,再跑 `easyui-doctor`(见下)与宿主自己的门禁。

### Tailwind `@source`

Tailwind v4 不扫描 `node_modules`,宿主必须把安装后的 EasyUI 源码加进来,路径相对 `globals.css`:

```css
/* apps/<app>/app/globals.css */
@source "../node_modules/@easy-enterprise/ui/src";
```

改完构建一次,确认库组件里的工具类(如 `rounded-[var(--radius-surface,0.5rem)]`)出现在产物 CSS。

### 样式入口与构建配置

`globals.css` 按包名导入:`@import "@easy-enterprise/ui/layers.css"` 必须是第一条语句(先于 `tailwindcss`),随后是 `theme.css`;用表格时加 `table.css`,用 A4 打印页时加 `print.css`。

- `next.config.ts` 保留 `transpilePackages: ["@easy-enterprise/ui"]`;`optimizePackageImports` 可照常列 `dayjs`。
- vitest:tgz 内是 TS 源码,宿主 `vitest.config.ts`(或带 `test` 配置的 `vite.config.ts`)用 `@easy-enterprise/ui/vitest` 预设(inline 本包,并把 antd 技术栈按 ESM 入口整组预打包),保留 `esbuild.jsx: "automatic"`,见下文「vitest 预设」。shell 组件的 `vi.mock` 按安装后的源文件路径写(如 `../node_modules/@easy-enterprise/ui/src/shell/Sidebar`),不要 mock 入口:`AppShell` 在包内用相对路径装配 Sidebar / MobileNav / Topbar,入口级 mock 拦不到。可以这样深引的只有 `scripts/shell-mock-seams.mjs` 列出的 shell 接缝(Sidebar / MobileNav / Topbar / nav-intent-context / shell-session/load-order),其余一律走公共入口。
- 门禁:`eslint.smells.config.mjs` 展开 `@easy-enterprise/ui/eslint-smells`,脚本用 `easyui-check-smells`,见 [`GATES.md`](GATES.md)。测试写法用 `easyui-check-test-lint --cwd <应用目录>`(全量门禁)与 `--changed <改动文件…>`(内循环),与 smells 并列跑,见 [`GATES.md`](GATES.md)「测试写法门禁」。
- Docker:安装依赖前 `COPY vendor ./vendor`(目录结构与 `file:` 相对路径一致),`.dockerignore` 不能排除 `vendor/`。

### vitest 预设

```ts
// apps/<app>/vitest.config.ts
import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";
import { defineConfig, mergeConfig } from "vitest/config";

export default mergeConfig(
  easyUiVitestPreset({ root: import.meta.dirname }),
  defineConfig({ esbuild: { jsx: "automatic" }, test: { /* 宿主自己的配置 */ } }),
);
```

dev / build / 测试共用一份 `vite.config.ts` 的宿主(如 EasyAuth)照样无条件调用:不在 vitest 下(`process.env.VITEST` 未设)时预设返回 `{}`,`vite dev` / `vite build` 不受影响,构建环境不装 vitest 也能加载配置。

```ts
// frontend/vite.config.ts
import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";
import { defineConfig, mergeConfig } from "vitest/config";

export default defineConfig(({ command }) =>
  mergeConfig(easyUiVitestPreset({ root: import.meta.dirname }), {
    base: command === "build" ? "/static/app/" : "/",
    esbuild: { jsx: "automatic" },
    build: { /* … */ },
    test: { environment: "jsdom" /* 不再写 server.deps.inline */ },
  }),
);
```

- 片段只写 `test.*`:别名放在 `test.alias`,由 vitest 自己并进 `resolve.alias`,不改动宿主的 `resolve`。
- 预设提供 `test.server.deps.inline: ["@easy-enterprise/ui"]`,宿主不再自己写;`antd`、`antd/locale/*`、`@ant-design/cssinjs`、`@rc-component/form`、`dayjs`(含 `locale/*`、`plugin/*`)别名到 antd 依赖图里的 ESM / 同一份文件,并与 `react-dom` 一起预打包。`projects` 用 `extends: true` 的子项目同样生效。
- vitest 3 与 vitest ≥ 4.1.12 可用(按版本写 `deps.optimizer.web` / `client`,另加 `ssr`);更早的 4.x 直接报错。
- `extraPrebundle: [...]` 追加宿主自己引入、且测试里不 `vi.mock` 的包(如 antd 其它语言包、`dayjs/locale/ja`)。不能放本包:子路径 `vi.mock` 要拦到包内引用,本包只能 inline。antd 与 EasyUI 都引入的运行时包必须都在集合里,否则同一个包出现两份实例。

### 根部 Provider 与入口

- 应用根挂一次 `EasyUIProvider`,完整属性见 [`DESIGN-SPEC.md`](DESIGN-SPEC.md) §5.10 与 [`COMPONENTS.md`](COMPONENTS.md)。Next 宿主改用 `@easy-enterprise/ui/next` 的 `NextEasyUIProvider`;`shallowQuery` / `basePath` 见 [`NEXT.md`](NEXT.md)。
- 钉钉 H5 宿主用 `@easy-enterprise/ui/dingtalk`,见 [`DINGTALK.md`](DINGTALK.md)。
- 无外框页与 A4 打印页用 `@easy-enterprise/ui/workspace`(`WorkspaceFrame`)与 `@easy-enterprise/ui/print`,见 [`WORKSPACE.md`](WORKSPACE.md)。
- 只用 `package.json` `exports` 列出的公共入口;入口内的导出名见 `api-surface.json`。内部文件(如 `./primitives/*-parts`)不可深引。
- 宿主 Playwright 巡检用 `@easy-enterprise/ui/testing/playwright`,不要复制 gallery 的巡检脚本;用法、`data-align-ignore` 豁免与巡检规则见 [`testing.md`](testing.md)。

### 按子路径导入

根入口重新导出布局 / 外壳 / 企业面 / 数据 / 模板;`./antd` / `./table` / `./charts` 与重界面只走子路径(见 [`COMPONENTS.md`](COMPONENTS.md))。每个公共名字都在对应子路径入口有导出,新代码一律写最具体的子路径,存量用 codemod 一次改完:

```bash
pnpm exec easyui-codemod subpath-imports --cwd frontend            # 预览(unified diff + [跳过] 说明)
pnpm exec easyui-codemod subpath-imports --cwd frontend --write    # 写入,再跑 prettier / lint --fix 整理 import 顺序
```

- 选入口的规则:在导出该名字的所有子路径里取导出名字最少的(叶子入口 `./primitives/button` 优先于区域入口 `./primitives`),并列取路径更短,再按字典序;`./testing*` 与 `/index` 别名不选。
- 事实来源是宿主已安装包的 `api-surface.json` 与 `package.json`。
- 根部 Provider 与应用级基础件(`EasyUIProvider`、`UiLocaleProvider`、`MotionPolicy`、`useDefaultLabels` 等)在 `@easy-enterprise/ui/core`;只要动效策略时用更小的 `@easy-enterprise/ui/motion-policy`。
- 没有子路径入口的名字留在根入口并标 `[跳过]`;带注释、默认导入、命名空间导入的 import 整条不动。
- 测试里的 `vi.mock("@easy-enterprise/ui")` 在改成子路径后失效:codemod 在输出末尾(`--json` 的 `warnings`)列出这些文件但不改写,需逐个改成 mock 对应子路径并重跑测试。

## 3. 接入自检:`easyui-doctor`

`easyui-doctor`(随包 bin)静态读宿主 frontend 的文件,核对接入是否正确;不安装依赖、不联网。frontend 根指含 `pnpm-workspace.yaml` 的 pnpm 工作区根,从 `--cwd`(默认当前目录)起找:本目录、本目录的 `frontend/`、再逐级向上。应用是工作区根包与 `packages` 列出的目录(`*` 不跨层,`**` 跨层,`!` 排除;没写 `packages` 时按 `apps/*`)里声明了 `@easy-enterprise/ui` 的包。

```bash
pnpm exec easyui-doctor                      # 在 frontend/ 下执行,也可在仓库根执行
pnpm exec easyui-doctor --cwd frontend --app web
pnpm exec easyui-doctor --json               # { ok, root, summary, checks: [{ id, status, file, detail, fix }] }
pnpm exec easyui-doctor --suggest            # 另外扫描应用源码,提示库已自带的宿主代码
pnpm exec easyui-doctor --rules              # 打印随包 UI-RULES.md 的绝对路径
```

应用包脚本写法:`"doctor": "easyui-doctor --cwd ../.."`(`apps/*` 布局);工作区在仓库根、应用在 `frontend/` 时(EasyAuth),`frontend/package.json` 写 `"doctor": "easyui-doctor"`,在仓库根等价于 `easyui-doctor --app frontend`,输出路径相对仓库根。`--app` 取 `apps/` 下的目录名、相对工作区根的路径或 `.`(根包),默认检查所有声明了 `@easy-enterprise/ui` 的包。每项输出 `[通过|警告|失败|跳过] <id> <文件>: <说明>`,警告与失败附「修复」提示。退出码:`0` 无失败项;`1` 有失败项;`2` 参数错误或找不到 frontend 根(需含 `pnpm-workspace.yaml`)。

| 级别 | 检查项(id) |
| --- | --- |
| 失败 | `release-age-exclude`:`pnpm-workspace.yaml` 豁免 `@easy-enterprise/ui` |
| 失败 | `package-manager`:工作区根 `package.json` 钉死精确的 `pnpm@X.Y.Z`;工作区根没有 `package.json` 时看各应用包 |
| 失败 | `vendor-dependency` / `vendor-single-version`:依赖是 `file:` 指向存在的 tgz(相对本 `package.json`,`file:vendor/…` 与 `file:./vendor/…` 等价),tgz 在工作区根的 `vendor/` 或应用自己的 `vendor/`;该目录只留一个版本,各 `package.json` 指向同一个 |
| 失败 | `tailwind-source`:`@source` 指向安装后的包且层数正确(样式入口按 `app/globals.css` 等 Next 位置,再找 Vite 的 `src/styles/index.css`、`src/index.css`) |
| 失败 | `layers-css-first`:去掉注释后,`globals.css` 第一条语句是 `layers.css`,先于 `tailwindcss` |
| 失败 | `vitest-inline`:`test.server.deps.inline` 含 `@easy-enterprise/ui`(用预设即满足) |
| 失败 | `dockerfile-vendor-first` / `dockerignore-vendor`:工作区根与应用目录下的 Dockerfile 以工作区根为构建上下文,安装依赖前已带上 vendor 目录(`COPY vendor`,应用内 vendor 则 `COPY frontend/vendor` 或整个 `frontend/`);`.dockerignore` 没有排除它(按 Docker 规则:相对构建上下文根,排除上级目录也算,`!` 重新纳入,最后匹配的一条生效) |
| 失败 | `transpile-packages`:`next.config` 的 `transpilePackages` 含本包 |
| 失败 | `legacy-submodule-refs`:配置文件里没有 `packages/easy-enterprise`、`ui:test`、`@easy-ui`、`link:` 等残留 |
| 警告 | `vendor-installed-version`(已装版本与 tgz 不一致)、`happy-dom-cancel-patch`、`smells-wiring`、`vitest-esbuild-jsx`、`vitest-preset`(没有用 `@easy-enterprise/ui/vitest` 预设;没有 `vitest.config.*` 时 vitest 类检查读带 `test` 配置的 `vite.config.*`)、`legacy-test-mocks` |

doctor 只看工作区根内的文件;`pnpm why react` 与 lockfile integrity 需手工核对。

### `--suggest`:库已自带的宿主代码

升级后手动跑。用 TypeScript 语法解析(需要宿主装了 `typescript`)扫描应用源码,找出库已提供的能力。建议项一律是警告(`suggest-*`),不改变退出码;JSON 每项带 `line` 与 `replacement`。有意保留的写法在所在行或上一行写 `// easyui-suggest-ignore`(JSX 里 `{/* easyui-suggest-ignore */}`),后面可跟检测项 id,不写则豁免该处全部检测项。库版本取宿主已安装包的版本,低于某建议所需版本时只给一条 `skip`。

| id | 命中 → 换成 |
| --- | --- |
| `suggest-cache-key` / `suggest-loader-signal` | `useAsyncData` 的 `cacheKey` → `key`;加载函数不用 `signal` → `(signal) => api(…, { signal })` |
| `suggest-async-data-fork` / `suggest-shell-fork` | 自写 `useAsyncData` 缓存 / 壳身份 Hook → `@easy-enterprise/ui/data`、`createEnterpriseShellSession` |
| `suggest-link-button` / `suggest-shimmer` / `suggest-search-input` | `<LinkButton>` / 手写 `animate-pulse` 占位 / 手写防抖搜索框 → `<Button href>` / `<Skeleton>` / `SearchInput` |
| `suggest-table-catalog` / `suggest-copied-label-catalog` | 复制了库文案目录 → 省略 `labels`,只保留有差异的键 |
| `suggest-next-router` / `suggest-router-link-events` | 自写 Next 路由适配 / `EasyRouter.Link` 没有转发指针与点击事件 → `useNextEasyRouter` |
| `suggest-test-id-props` | 库组件上被移除的 `data-test-id` / `dataTestId` → `testId`(`easyui-codemod test-id-props`) |
| `suggest-root-import` | 根入口 import → 子路径入口(`easyui-codemod subpath-imports`) |
| `suggest-copied-hook` / `suggest-copied-component` / `suggest-copied-playwright` | 复制了库的纯 Hook(`usePrefersReducedMotion` / `useMediaQuery` / `useIsPhone` 等)、`StatCard`、Playwright 巡检工具 → 直接 import 库版本 |
| `suggest-antd-shell` / `suggest-antd-field` | 直接用 antd 的 Drawer / Descriptions / Tabs / Modal / Table / Input / Select / DatePicker 等 → `SlideOver` / `DescriptionList` / `TabList` / `Dialog` / `ClientTable` · `DataTable` / `FieldInput` / `FieldSelect` / `FieldDatePicker` 等 |
| `suggest-ui-rules` | agent 指引没有引用 `UI-RULES.md` → 加一行引用(见下) |

另有 `suggest-badge-usage`、`suggest-secondary-variant`、`suggest-stretched-layer`、`suggest-adhoc-spacing`、`suggest-form-engine`、`suggest-easyframe-mocks`,说明与修复建议随输出给出。

### 让 agent 读到 `UI-RULES.md`

包根随附 [`UI-RULES.md`](../UI-RULES.md)(页面编写规则)。在宿主的 CLAUDE.md / AGENTS.md 加一行(路径按宿主 `node_modules` 位置调整):

```md
搭建或修改界面前先读 `frontend/apps/<应用>/node_modules/@easy-enterprise/ui/UI-RULES.md`,并遵守其中的 lint 规则。
```

## 4. 升级时的机械改写:`easyui-codemod`

`easyui-codemod`(随包 bin)把升级时的机械改动做成按需改写。默认只预览(unified diff),确认后加 `--write`;它是唯一会改宿主源码的入口,不碰 `node_modules` / `vendor` / `.next`,需要宿主已装 `typescript`。改写幂等,拿不准的写法原样保留并标 `[跳过]` / `[待办]`。退出码:`0` 完成(含无改动);`2` 参数错误、转换名未知或找不到 frontend 根。

```bash
pnpm exec easyui-codemod --list                                           # 可用转换与说明
pnpm exec easyui-codemod <转换名> --cwd frontend --app web               # 预览
pnpm exec easyui-codemod <转换名> --cwd frontend --app web --write       # 写入;--json 输出 { files: [{ file, edits, diff, notes }] }
```

| 转换 | 做什么 |
| --- | --- |
| `subpath-imports` | 根入口 import 拆成最具体的子路径入口(见上) |
| `table-catalog-labels` | `DataTable` / `ClientTable` 的 `labels` 与已安装 `TABLE_LABEL_CATALOG` 完全一致则删除;大部分相同则只留差异键 |
| `test-id-props` | 库组件上的 `data-test-id` / `dataTestId` → `testId`;`Button` / `Switch` 等透传到 DOM 的组件、DOM 元素、宿主自己的组件不动 |
| `type-scale` | 像素字号 / 间距类名与 token / 阶梯完全相等时改写(`text-[13px]` → `text-body`,`mt-[16px]` → `mt-4`);不相等的标 `[跳过]` 并给最接近的 token |
| `form-span` | 表单 `span` 档位 → 列数(`span="lg"` → `span={2}`,`xs` / `sm` / `md` 删除或写 `span={1}`) |
| `form-grid` | `FormGrid` / `FormLayout` 删除 `columns` / `pack`,其余标 `[待办]` |
| `field-0.34` | `Field` / `FormField` / `FormFieldGroup` 删除 `controlHeight` / `labelBand`,宿主转发与标签里的单位标 `[待办]` |

## 5. 扩展点而非复制

不要为了改一点行为把 EasyUI / EasyFrame 的文件复制进宿主再改:复制出来的文件脱离上游修复,升级只能人工比对。需要不同行为时向上游提需求,要一个 prop、slot、provider、option 或回调;落地之前用包装组件或自己的 provider 在外层组合。vendor 的 tgz 不允许手改,下次升级会被覆盖且 integrity 失配。
