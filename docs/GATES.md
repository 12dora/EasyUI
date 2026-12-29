# 代码坏味道门禁(EasyUI 共享口径)

EasyUI 把「函数规模 / 圈复杂度 / 文件规模」这套门禁定义在包里,宿主直接继承,不各自抄阈值。交付物:

- `@easy-enterprise/ui/eslint-smells`:eslint flat-config **片段**(`eslint.smells.config.mjs`),只有规则,没有 parser / ignores;唯一注册的插件是自带的 `easy-ui`(规则源码在 `scripts/eslint-plugin-easy-ui/`)。
- `easyui-check-smells`:bin(`scripts/check-smells.mjs`),跑 eslint、文件规模扫描与霰弹门禁(见下文),再与 JSON 基线做棘轮比对。
- `easyui-check-message-keys`:bin,比对 zh / en 文案目录的 key 集合;不依赖 eslint,不进棘轮。
- `easyui-check-demo-bundle`:bin,扫描正式构建产物里的演示夹具标记;不依赖 eslint。
- `easyui-doctor` / `easyui-codemod`:接入自检与升级改写,见 [`DISTRIBUTION.md`](DISTRIBUTION.md)。

## 边界:它只判坏味道,不替代宿主的 eslint

`easyui-check-smells` 只统计 `TRACKED_RULES`(`scripts/smells-core.mjs`):圈复杂度、函数 / 文件规模、`max-depth`、`max-params`、`max-nested-callbacks`、`no-explicit-any`、`no-console`、`no-warning-comments` 与下文的 `easy-ui/*` 规则。宿主 config 里其余规则(`react-hooks/*`、`no-unused-vars`、import 顺序、a11y)不体现在它的输出与退出码里:棘轮语义是「存量冻结、只准变小」,正确性规则不该有存量。

> 宿主必须在 `easyui-check-smells` 之外保留自己的 `eslint` / `next lint` 步骤:本 CLI 绿了只说明坏味道没变差,不说明 lint 干净。

唯一不会被漏掉的例外是**解析失败**:eslint 吐出 `fatal` 消息(语法错、parser 配错、tsconfig 没覆盖该文件)时 CLI 退出码 `2`,不把解析不了的文件当作零违规。

## 依赖

片段与 CLI 从**宿主的**依赖树加载工具链(peer 依赖):`eslint` ≥ 9(flat config;CLI 优先 `require` 宿主的 eslint)、`typescript` ≥ 5(`scripts/smells-core.mjs` 用 `ts.createScanner` 数 SLOC;霰弹门禁优先用宿主的 typescript 解析源码)。本仓用同名 devDependencies 跑门禁。

## 阈值

| 项 | 阈值 | 备注 |
| --- | --- | --- |
| `complexity` | 10 | 与后端 ruff `max-complexity` 对齐 |
| `max-lines-per-function` | 80(`.ts`)/ 120(`.tsx`) | 跳空行与注释,含 IIFE |
| `max-lines` | 500 | 跳空行与注释 |
| `max-depth` | 4 | |
| `max-params` | 5 | 再多就收进一个对象参数 |
| `max-nested-callbacks` | 3 | `**/*.test.*`、`**/tests/**` 豁免 |
| `@typescript-eslint/no-explicit-any` | error | 需要宿主已注册该插件 |
| `no-console` | error | `scripts/**` 豁免 |
| `no-warning-comments` | error | `todo` / `fixme` / `xxx` / `hack`,欠账进 issue |

### 文件规模

SLOC 口径:跳空行、注释与纯 `{/* */}` JSX 注释行。按分类取最先命中的档位:

| 分类 | 判定 | 阈值 |
| --- | --- | --- |
| message JSON | `messages/**/*.json` | 400 |
| 测试 / 夹具 | `tests?/` 目录或 `*.test.*` / `*.spec.*` | 400 |
| Next 路由页 | `app/**/page.tsx`(含 `app/page.tsx`、`src/app/page.tsx`) | 250 |
| wrapper / facade | `index.ts`、`*.{boundary,facade,guard,provider,wrapper}.{ts,tsx}`、`app/**/layout.tsx` | 180 |
| 生产代码 | 其余 `.ts` / `.tsx` / `.json` | 500 |

阈值从 `eslint.smells.config.mjs` 与 `scripts/smells-core.mjs`(`SIZE_THRESHOLDS`)导出为常量,文档与测试引用数字请 import。

## `easy-ui` 插件规则

下列规则都是 error、按条数进棘轮(新规则纳入见「棘轮规则」)。EasyUI 自己的 `src/**` 默认关闭,另有说明的除外。

| 规则 | 范围 | 报什么 |
| --- | --- | --- |
| `no-adhoc-card` | `.tsx` / `.jsx` | 同一 className 凑齐圆角 + 边框 + 纸面 / 阴影(手搓卡面),改用 `Card` |
| `no-arbitrary-type-spacing` | `.tsx` / `.jsx` | `text-[Npx]`、`m* / p* / top-[±Npx]` 等像素任意值;`rem` / `%` / `var()` 不管 |
| `no-adhoc-form-spacing` | `.tsx` / `.jsx` | `Field` / 表单容器 / 模板区块上手写 `space-y-*` / `gap-*` / `mt-*` / `mb-*` / `my-*` / `py-*` |
| `no-lonely-card-filter` | `.tsx` / `.jsx` | 带 `CardHeader` 的 Card 内,`CardBody` / `CardInset` 首子放筛选或切换控件;改放 `CardHeader toolbar` |
| `no-direct-motion-import` | 全部脚本 | 直引 `motion`、`framer-motion`、`react-spring`;改用 `Reveal` / `DataRegion` / `TabSwitch` / `CollapseReveal`。`import type` 放行 |
| `no-container-key-remount` | 全部脚本 | 页面容器组件(模板、`AppShell`、`TabSwitch`、`DataRegion`、`KeepPreviousFrame`、`PageHeader`)上写 `key`;`.map()` 等列表回调里的 key 不报 |
| `no-layout-animation` | 全部脚本 | 动画对象里的布局属性(`width` / `height` / `margin*` / `padding*` 等)、`transition-all`、内联 `transition: height` |
| `no-raw-disclosure` | 全部脚本 | 原生 `<details>`,以及带 `aria-expanded={x}` 的元素(排除弹层 / 菜单 / 组合框)同级出现裸 `{x && …}` / `{x ? … : null}`;改用 `Disclosure` / `CollapseReveal` |
| `no-raw-motion-duration` | 全部脚本 | 宿主 `className` 里的原始时长类(`duration-150` / `duration-200` / `duration-[200ms]` 等非 `--duration-*` token)或 `transition-all`;改用 `duration-[var(--duration-fast\|base\|page)]` 或动效原语 |
| `no-raw-format` | 全部脚本 | `.toLocaleString(` 系列、`Intl.*Format(`、`dayjs(x).format(`;改用 `@easy-enterprise/ui/format` 与 `<Money>` |
| `no-hardcoded-locale-path` | 全部脚本 | 写死 `/zh-CN` / `/en` 前缀的路径;改用 `localeHref(locale, path)`(`@easy-enterprise/ui/url`) |
| `no-badge-in-numeric-column` | `.tsx` / `.jsx` | 数值列(`align: "right"`、`moneyColumn` / `quantityColumn` / `numericColumn` / `metricColumn`、键名命中 `numericKeys`)的 `render` 里放 `Badge` / `StatusBadge` |
| `no-cell-padding-style`(0.87) | `.ts` / `.tsx` / `.js` / `.jsx` / `.mjs` / `.cjs` / `.mts` / `.cts`(配置块 `easyui/smells/table-columns`) | 列的 `onCell` / `onHeaderCell` 返回的 `style`(对象字面量、同文件 const、`as` 断言后的标识符、条件式每一支;返回同文件 const 对象或同文件帮手函数一层)含 `padding` / `paddingInline` / `paddingLeft` / `paddingInlineStart` / `paddingRight` / `paddingInlineEnd`:内联样式压掉表格边距,首列贴卡片边;收窄格子用表格的 `cellPaddingInline` |
| `badge-usage` | `.tsx` / `.jsx` | `removedTone`(旧色调名)、`attributeBadge`(徽标显示来源 / 类型 / 渠道等属性)、`deltaBare`(`<Delta>` 无 `caption`)、`antdTag`(antd `<Tag color>` 当徽标) |
| `require-data-test-id` | `.tsx` / `.jsx` | 可交互元素缺 `data-test-id`;库组件只认 `testId`(写原生 `data-test-id` 报 `nativeTestId`),`next/link` 等直落 DOM 的组件只认 `data-test-id`(写 `testId` 报 `domTestId`)。测试 / 故事文件内置放行 |
| `require-loader-signal` | 全部脚本 | `useAsyncData` 的加载函数与 `useLongTask().start` 的任务没有用到 `signal`;`withSignal` / `withSignalArgs` 视为已透传。测试文件默认放行 |
| `no-hand-rolled-stale-overlay` | `.tsx` / `.jsx` | 同一元素凑齐「刷新信号 + 拦截点击 + 变淡」,或「铺满的半透明遮罩 + 旋转器」(`spinMask`);改用 `KeepPreviousFrame` |
| `demo-import-guard` | 全部脚本 | 动态 `import()` 演示路径(`demo/`、`demo-*`)而外层没有就地的 `process.env.<NAME> === "true"` 守护;非演示文件静态 import 演示路径 |
| `page-header-slots` | `.tsx` / `.jsx` | `PageHeader` 的 `meta`(已删除的杂物槽);`status` / `dataAsOf` / `views` / `facts` / `tabs` 放了不合规的内容;`actions` 里出现 `TabList` / `SegmentedToggle` / `FilterBar`;`facts` 里的 `DescriptionList` 显式写了静态的非 `inline` `layout`(页头内缺省就是 inline,去掉属性);运行时由对齐审计 `page-header-facts` 兜底(事实行 `dl` 必须 inline、名值字号相等) |
| `field-help-text` | `.tsx` / `.jsx` | `hint` 超过 24 计宽(约 12 个汉字,`hintMax`)、`description` 超过 80 计宽(`descriptionMax`)、控件旁的纯文字说明;改用 `description` / `help` |
| `no-unknown-class` | `.tsx` / `.jsx`;**EasyUI 自己的 `src/**` 也开** | `unknownLibraryClass`(`ui-*` / `eui-*` 不在随包 css 里)、`unknownColor`(颜色名不在 `@theme` / 默认色板)、`misspelled`(与关键字工具类只差一个字符) |
| `no-button-negative-margin` | `.tsx` / `.jsx`;**`src/**` 也开** | `Button` / `GuardedButton`(选项 `components` 另加宿主包装)的 `className` 写负外边距 `-m` / `-mx` / `-my` / `-ml` / `-mr` / `-ms` / `-me`(含同文件 `const` 一层):按钮伸出省略格子,悬停底色 / 焦点环被裁;链接文字对齐列头用 `variant="link" inline` |
| `require-antd-modal-destroy` | `.tsx` / `.jsx`;**`src/**` 也开** | 从 `antd` 引入的 `Modal` / `Drawer` 缺 `destroyOnHidden`(与库的模态层同在 z 1000,不卸载会压在 `SlideOver` / `Dialog` 下) |
| `no-direct-antd-form` | 全部脚本 | 从 `antd` 直接引入 `Form`(含别名、只用 `Form.Item` / `Form.useForm`、`export { Form } from "antd"`、`export * from "antd"`、`antd/es/form` 的默认引入与再导出、`antd` 命名空间上的 `.Form` 与解构);改从 `@easy-enterprise/ui/antd/form-field` 引入,库级表单默认值(`autoComplete="off"`)才生效。只引类型放行 |

所有规则只看**静态写死**的写法(`className` 字符串、模板串、`cn()` / `clsx()` 实参、三元、`&&`、数组、对象键);变体前缀、`!`、`/50`、任意值先剥掉。带 `{...props}` 展开等静态判断不了的写法放行。写法与改法见 [`UI-RULES.md`](../UI-RULES.md)。

### 选项与逃生口

每条规则都有 `allow`(整文件放行的 glob,相对 eslint cwd,`**` 跨目录,`*` 不跨目录)。其余常用选项:

- `no-raw-format`:`dayjsNames`(视作 dayjs 的标识符,默认 `["dayjs"]`)。
- `no-hardcoded-locale-path`:`locales`(默认 `zh-CN` / `en` / `en-US` / `zh-TW`)。默认放行测试文件,显式传 `allow` 会整体替换这份默认。
- `no-badge-in-numeric-column`:`components`(追加要盯的组件名)、`numericKeys`(判定数值列键名的正则源码,整体替换)。
- `require-data-test-id`:`components`(整体替换默认名单,`[]` 只查原生元素)、`domComponents`(属性直落 DOM、只认 `data-test-id` 的组件,默认 `["Link"]`)。
- `require-loader-signal`:`ignoreTests`(默认 `true`)、`helpers`(视为已透传 `signal` 的包装函数名,整体替换)。
- `no-container-key-remount`:`components`(追加页面容器名)。
- `demo-import-guard`:`patterns`、`envNames`、`staticAllow`(整体替换默认)。
- `page-header-slots`:`components`、`statusComponents` / `statusSuffixes`、`dataAsOfComponents`、`viewsComponents`、`factsComponents` / `factsSuffixes`、`tabsComponents`、`filterComponents`、`overlayComponents`(整体替换默认),以及追加用的 `extra*Components`;`views: "forbid"` 禁止页头 `views`。
- `no-lonely-card-filter`:`cardComponents` / `headerComponents` / `bodyComponents` / `filterComponents`(整体替换默认),以及追加宿主筛选包装名的 `extraComponents`。
- `no-unknown-class`:`css`(宿主自己的 css 文件,其中的 `@theme` 颜色 / `--text-*` / `--font-*`、`@utility`、类选择器都算已登记;**有自己的 `@theme` 却没配 `css` 会被当成拼错**)、`colors`、`known`(`foo-*` 表示前缀)。

两种口子都要留痕:

```js
// 单点:行内注释,`--` 后的理由必填
// eslint-disable-next-line easy-ui/no-raw-format -- 导出 CSV 要机器可读的 ISO 串
const iso = dayjs(x).format("YYYY-MM-DD");

// 整文件:规则 options
rules: { "easy-ui/no-direct-motion-import": ["error", { allow: ["app/legacy/**"] }] }
```

宿主覆盖这些规则时保留 `"error"` 级别,不降成 `warn` / `off` 绕过。

### 字段组件自动识别

`field-help-text` 与 `no-adhoc-form-spacing` 需要知道哪些组件是 Field,宿主不在配置里登记,规则自己认。满足其一即是字段组件:

1. **根元素是 Field**:return 出来的根 JSX 元素全是 `Field`(`Ui.Field` 同)或已识别的字段组件,包装的包装一路追下去;支持函数声明、箭头函数、`forwardRef` / `memo`、别名、条件 / `&&` 返回。组件在本文件,或从项目内别的文件导入都行(相对路径,或最近 `tsconfig.json` / `jsconfig.json` 的 `paths` 别名;`index.ts` 的转发最多追 4 层)。
2. **JSDoc 标记 `@easyui-field`**:根元素不是 Field 的包装(`withUnit(Field)`、根是 `Tooltip` 的包装),或来自 `node_modules` 的宿主共享包,在声明前或 `import` 语句前写 `/** @easyui-field */`。

识别不到:根是 `div` / `span` / Fragment 的包装(把 Field 提到根,或写标记)、函数里动态造的组件、解析不了的导入。表单容器(自写的网格 / 分组,不是「标签 + 控件」单元)不要加标记,改用 `FormGrid` / `FormLayout` / `FormSection`。`easyui-doctor --suggest` 的 `suggest-adhoc-spacing` 只认 `Field` / `Form.Item`,不读被导入文件。

## 文案 key 对齐(`easyui-check-message-keys`)

把两份文案目录拍平成点分 key 集合比对,只在一边有的 key 一律失败(只比 key,不比译文):

```json
{ "scripts": { "lint:messages": "easyui-check-message-keys --pair messages/zh-CN.json,messages/en.json" } }
```

用法:`easyui-check-message-keys --pair <左>,<右> [--pair …] [--ignore <key 前缀>]…`

- JSON:`--pair messages/zh-CN.json,messages/en.json`;TS / JS 模块同一模块按 locale 取:`--pair lib/messages.ts#messages:zh-CN,en`(导出是函数就调 `messages("zh-CN")`,是对象就取 `messages["zh-CN"]`);两边在不同文件时各写各的:`--pair a.ts#zh,b.ts#en`。
- `.ts` 依赖 Node 类型剥离(Node ≥ 22.6,脚本自动带 `--experimental-strip-types` 重启);Node 太旧或模块里有无扩展名的相对 `import` 时给出明确报错,改成导出 JSON 或先用 `tsx` 产出。
- 拍平口径:嵌套对象 → `a.b.c`,数组按下标 `a.0`,函数 / 字符串 / 数字都是叶子,空对象 / 空数组本身算叶子。
- 退出码:`0` 对齐 / `1` 有 key 只在一边 / `2` 参数或加载错误。每边最多列 50 行。
- `--ignore <前缀>` 忽略故意只在一种语言里存在的 key:`a.b` 同时忽略 `a.b` 与 `a.b.*`,`*` 匹配一段,`**` 匹配任意层,可重复。不要在另一种语言里塞占位译文。

## 演示夹具不进正式包(`easyui-check-demo-bundle`)

`easy-ui/demo-import-guard` 管源码写法,本脚本管最终产物:宿主在演示夹具字符串里嵌入 `DEMO_FIXTURE_MARKER`(`@easy-enterprise/ui/demo` 导出),`next build` 后扫描产物目录,找到标记说明夹具没被摇掉。**必须扫「演示模式关闭」的正式构建**。

用法:`easyui-check-demo-bundle [--dir <产物目录>]… [--marker <标记>]… [--maps]`(CI 里 `easyui-check-demo-bundle --dir .next/static`)

- `--dir` 可重复,默认 `.next/static`;`--marker` 可重复追加;`--maps` 连 `.map` 一起扫;只扫文本产物(`.js` `.mjs` `.css` `.html` `.json` `.txt`)。
- 退出码:`0` 干净 / `1` 找到标记 / `2` 目录不存在、没有可扫描的文件或参数错误(没有产物不等于干净)。

## 测试写法门禁(`easyui-check-test-lint`)

静态扫描应用的 vitest 测试与测试辅助文件,拦住让测试变慢、变脆的写法。不跑测试、不用 TS 编译器:一遍字符扫描抹掉注释与字符串,再按正则判,中型应用(约 1000 个测试文件)全量约 1 s。

| 规则 | 命中 | 改法 |
| --- | --- | --- |
| `real-wait` | `setTimeout(cb, N)` / `window.setTimeout` 的延时 N > 0 或不是字面量(同文件 `const X = 数字` 可解析);包一层的等待工具(`function wait(ms)` / `const sleep = (ms) => new Promise(…setTimeout…)`)按调用处实参判,文件内无调用则判定义;`.waitForTimeout(` | `vi.useFakeTimers()` + `await vi.advanceTimersByTimeAsync(<组件延时>)`;只等微任务 / 渲染用 `@easy-enterprise/ui/testing` 的 `flush()` |
| `deep-import` | `import` / `export … from` / `import()` / `vi.mock` / `vi.importActual` / `require` 的说明符含 `node_modules/`、`@easy-enterprise/ui/src/`,或 `@easy-enterprise/ui/<子路径>` 不在 `package.json#exports` | 改用公共入口。例外只有 `scripts/shell-mock-seams.mjs` 的 shell 接缝(`src/shell/Sidebar`、`MobileNav`、`Topbar`、`nav-intent-context`、`src/enterprise/shell-session/load-order`),`easyui-doctor` 的 `legacy-test-mocks` 用同一份名单 |
| `local-shell` | 测试文件(`*.test.*`)自己调 `createRoot(`,或自定义 `settle` / `flush` / `tick` 函数(`function settle(`、`const flush = async () =>` …;同名变量不算,函数体里没有 `act` / `await` / `Promise` / 定时器的同名业务函数也不算) | `@easy-enterprise/ui/testing` 的 `mount()` / `flush()`,或本功能的 test kit |
| `allow-without-reason` | `test-lint-allow` 没写原因 | 补上原因 |

- 不判 `real-wait`:延时为 `0`、省略或显式 `undefined`;文件里有会伪造 setTimeout 的 `useFakeTimers(`(无参,或 `toFake` 含 `setTimeout`)时整个文件豁免,`toFake: ["Date"]` 之类不豁免(同一文件里切回真定时器再等的写法查不到)。`toFake` 与 `"setTimeout"` 只看代码与字符串字面量,注释里提到的不算。标识符延时先看是不是所在等待工具的形参,再找使用处之前最近一处仍在作用域内(按花括号配平)的同名声明:是 `const X = 数字` 且没被中间函数的同名形参遮住才取值,`let` / `var`、别的块里的 `const` 都按非字面量判;跨文件导入的等待工具只判它的定义处。
- 辅助文件(`*.test-support.*`、`*.test-mocks.*`、`*.test.mocks.*`、`*-test-kit.*`、`*test-utils*`、`*test-harness*`、`tests/`、`test/` 目录)判 `real-wait` 与 `deep-import`,不判 `local-shell`:共享外壳就该放在这里。
- 豁免:注释正文以 `test-lint-allow` 开头、其后是结尾 / 空白 / `:` 才算(`test-lint-allowed` 是普通注释),`// test-lint-allow: <原因>`、`/* … */`、JSX `{/* … */}` 都行,点名规则写 `// test-lint-allow real-wait: <原因>`。独占一行的注释管下一行,与代码同行的只管本行;没有原因本身就是一条 `allow-without-reason`。

范围:缺省扫描应用目录下上面列出的测试 / 辅助文件,排除 `*.spec.*`、`e2e/`、`__fixtures__/`、`*.d.ts`、import 了 `@playwright/test` 的文件,以及 `node_modules` / `.next` / `dist` / `coverage` 等目录;应用目录(如 `frontend/apps/web`)、EasyAuth(`frontend`)、EasyUI 自身用缺省即可。要改就在应用 `package.json` 加 `test-lint` 键(都可省略):

```json
{ "test-lint": { "roots": ["app", "components", "lib"], "include": ["**/*.test.tsx"], "exclude": ["lib/legacy/**"] } }
```

`roots` 缺省 `["."]`;`include` 替换缺省清单;`exclude` 追加在缺省排除之后。glob 相对应用目录,支持 `**` `*` `?` `{a,b}`。

```bash
easyui-check-test-lint --cwd apps/web                    # 全量,比对基线
easyui-check-test-lint --cwd apps/web --changed a.test.tsx b.ts   # 只查这些文件(不存在 / 不在范围内的忽略)
easyui-check-test-lint --cwd apps/web --files-from changed.txt   # 同上,清单每行一个路径
easyui-check-test-lint --cwd apps/web --init             # 首次:把现有问题登记成基线
easyui-check-test-lint --cwd apps/web --update           # 收紧基线
easyui-check-test-lint --json                            # 机器可读:ok / totals / regressions / improvements / findings
```

基线 `<应用目录>/.test-lint-baseline.json`:`{ "<相对路径>": { "<规则>": <条数> } }`,两级 key 排序。没有基线等于空基线。

- 某文件某规则的条数超过基线,或基线里没有 → 失败(退出码 `1`),只列这些文件 / 规则的位置;低于基线不失败,只提示一行「N 项已减少,可运行 … --update 收紧基线」。
- `--update` 逐项取 min(基线, 当前),删掉已删除的文件与归零的项;**从不调高、不新增**,被拒绝的项列出来并退出 `1`。`--init` 只在没有基线时可用。两者都要全量扫描,不能与 `--changed` 同用。
- `--changed` 的文件、`--files-from` 的清单文件及清单里的每一行,都先按当前目录解析,找不到再按应用目录解析;`--changed` 可重复,列表累加。
- 退出码:`0` 通过 / `1` 有新增问题 / `2` 参数错、基线或 `test-lint` 配置无法解析。

## 霰弹门禁(`easyui-check-smells` 内置)

防止同一条业务规则在多处各写一份(改规则时要改很多地方,漏一处就出错)。不加命令、不加开关:`easyui-check-smells` 每次都跑,扫同一批 `--targets` 里的 `.ts` / `.tsx` 生产代码(不扫测试、`*.d.ts`、`generated` 目录、`node_modules`、构建产物,以及宿主 eslint config 的 `ignores` 命中的文件),结果写进同一份基线。Python 侧(EasyFrame `quality_gates`)口径相同。

三条规则进基线,存量冻结、只准变少,按文件计条数:

| 规则 | 什么算一处 | 怎么改 |
| --- | --- | --- |
| `shotgun-clone` | 两个文件里有函数体相同的函数(局部变量名、类型不同也算,与模块顶层同名的局部变量也按局部算;属性名、简写属性的键名、运算符、字面量要相同;函数体 ≥ 40 个语法节点;同一文件里的两份不算;外层函数整体相同时不再重复报里面的小函数) | 保留一处,其余改为调用它 |
| `shotgun-valueset` | 同一组取值(≥ 2 个字符串 / 数字常量、至少一个字符串;含 `null` / `undefined` / 布尔的不算;成员全是语言类型名(含 `typeof` 的全部返回值)、全是标点 / 运算符、全是中文数字的集合是检测器噪声,见下文「检测器噪声」)在 ≥ 2 个文件里各写一份,且写在判定位置:`[...].includes(x)`、`new Set([...]).has(x)`、同一主语的 `x === "a" \|\| x === "b"`、模块顶层的大写常量 `const EDITABLE = [...]`(可带前导下划线) | 定义在一处(常量或函数),各处引用 |
| `shotgun-owner` | 登记过属主的规则,它的特征出现在属主文件与镜像文件之外(见下);每个文件每条规则每个特征只报一条,报在第一处没豁免的行。属主的函数体 / 取值集合被复制时只报这一条,不再同时报 clone / valueset | 改为调用属主 |

### 属主登记表

每个仓库**一个**登记表 `shotgun-owners.json`,放在仓库根:从运行目录往上找这个文件,找到含 `.git` 的目录(仓库根)为止,没有 git 的源码树一直找到文件系统根。没有登记表就只跑前两条规则;但基线里已有 `shotgun-owner` 存量时找不到登记表是硬失败(真要撤销全部属主规则,就留一份 `{"rules": []}` 再 `--update`)。一条规则写一行,`name` / `owner` / `desc` 必填,路径一律相对登记表所在目录(开头的 `./` 会去掉;不能写绝对路径或 `..`):

```json
{
  "rules": [
    {"name": "可编辑状态", "owner": "frontend/apps/web/lib/status.ts::isEditable", "desc": "草稿与失败可编辑"},
    {"name": "车牌格式", "owner": "backend/app/plates.py::plate_text", "mirror": ["frontend/apps/web/lib/plates.ts::plateText"], "fixture": "backend/tests/fixtures/plates.json", "desc": "…"},
    {"name": "公斤换吨", "owner": "frontend/apps/web/lib/units.ts::KG_PER_TON", "forbid": {"values": [1000], "calls": ["toFixed"], "regex": ["^\\d+$"]}, "desc": "…"}
  ]
}
```

- 顶层可选 `"exclude": ["/gallery/"]`:相对运行目录的路径(前面补 `/`)里含这些片段的文件不参与三条霰弹规则与候选报告(演示站、一次性脚本之类)。只用于纯前端登记表:EasyFrame Python 门禁的登记表解析只认 `rules`,前后端共用登记表的宿主继续用 `gates.json` 的 `shotgun.exclude`(相对仓库根)。本仓排除 `/gallery/`:陈列站是演示页(不随包发布),页面里的 `sm / md / lg` 尺寸档、周一到周日标签、演示用的 `wait` 之类各写各的,不代表业务规则散落。
- `owner` / `mirror`:`.py` 或 `.ts .tsx .mts .cts .js .jsx .mjs .cjs`(`.py` 归 Python,其余归 TS),可带 `::符号`(函数、类、`类.方法`、模块顶层常量、顶层常量对象的属性 `对象.属性`,可多层如 `zh.form.save`;同名的重载签名 / `type` / `interface` 让位给值声明);不带就是整个文件。两条规则的属主按规范化后的 路径 + 符号 查重。
- 特征从属主源码里自动取:取值集合、正则(字面量与 `new RegExp("…")`,只比源码不比 flags;模式串不再当普通字符串重复报)、有辨识度的字符串(≥ 2 个汉字,或 ≥ 6 个字符且不是纯标识符:带点的权限码、路径、格式串算;`pending_approval` 这类纯标识符不论多长都不取,状态码要约束就写进 `forbid.values`)、属主自己的函数体。JSX 文本算字符串;对象键、超过 300 个字符的字符串不算。`forbid` 再显式加:`values`(只收字符串 / 数字,负数按负数精确匹配)、`calls`(被调函数名,`new Foo()` 也算调用 `Foo`)、`regex`(正则源码);`columns`、`attrs` 只给 Python 用(共享登记表保持同一结构,TS 侧校验格式但不做匹配);`ignore` 去掉不想当特征的自动特征(字符串 / 正则源码写字符串,取值集合写数组)。带 `::符号` 的属主一个特征都取不出、又没写 `forbid`,是硬失败(「属主里没有可提取的特征，请在 forbid 里写明」)。
- 属主文件本身与 `mirror` 里的文件不报。`mirror` 是另一种语言里的同一份实现(前后端各一份):登记了 `mirror` 就必须登记 `fixture`,而且两边的测试都要读这份夹具(按文件名搜:TS 侧要有 `*.test.ts(x)` 提到它)。
- 每种语言只从本语言的属主取特征、只查本语言的文件;跨语言的复制只靠 `mirror` + 共用夹具约束。属主 / 镜像 / 夹具文件是否存在,两边的扫描器都查(不分语言)。

登记表自检失败是**硬失败**(`shotgun-registry`,不进基线,先打印,退出码 `1`,`--update` 也不写基线),提示带登记表行号与格式说明:不是合法 JSON / 有不认识的字段(顶层只能有 `rules` / `noise`) / 缺 `desc` / 路径不合规 / 不支持的文件类型 / `forbid` 取值不合规;规则名重复;两条规则同一个属主;属主 / 镜像文件不存在;`::符号` 找不到(「属主已改名或删除，请更新登记」);`fixture` 不存在;有 `mirror` 没 `fixture`;夹具没被 TS 测试读到。

### 豁免

确属不同口径时,在被报的那一行或上一行写注释 `// 霰弹豁免:<理由>`(全角冒号也行;多行注释 / JSDoc 也行;JSX 里写 `{/* 霰弹豁免:<理由> */}`)。模块顶层常量还可以写在赋值那一行的上方(多行数组也管得到)。只认真正的注释,字符串里的同样字样不算。

- 「霰弹豁免」后要**紧跟**冒号(中间不能有空格),写在注释里任何位置都行;理由为空或照抄「<理由>」→ 硬失败「豁免须写理由」;注释以「霰弹豁免」开头却没有紧跟的冒号(如「霰弹豁免 ：理由」)→ 硬失败「豁免格式应为 霰弹豁免：理由」;句子中间顺带提到「霰弹豁免」不算。尾逗号之后、右括号前、空块里的注释同样认。
- 先分组、再剔除被豁免的成员:两份拷贝豁免其中一份,另一份也不再报;豁免了外层函数,这一对连同里面嵌套的函数一起清掉。
- 通过时摘要打印「霰弹豁免在用 N 处」(只算真的压掉了一条结论的豁免)。回退时按文件列出「该文件全部霰弹位置(其中 N 条为新增)」。

### 检测器噪声

有些重复不是业务规则,检测器直接忽略(只作用于 `shotgun-valueset` / `shotgun-clone`;登记过属主的 `shotgun-owner` 照常报)。口径与 EasyFrame 的 Python 实现相同。

- 内置(所有宿主,不用配置):取值集合的成员**全部**是运算符 / 标点(不含任何字母、数字字符;`"-0"` / `"+0"` 也算),如 `{<, <=, >, >=}`、`{"", "-0"}`、`{".", ".."}`;全部由中文数字(一二三四五六七八九十百千零〇两)组成,如 `{一, 二, 三, 四}`;全部是语言类型名(`int float str bool bytes number string boolean bigint symbol object undefined function null list dict tuple set`,大小写敏感;含 `typeof` 的全部返回值,`typeof v === "string" || typeof v === "number"` 也由这条忽略),如 `{number, string}`。测试辅助文件 `*.test-mocks.*`、`*.test-support.*`、`*.test-kit.*`、`*-test-kit.*`、`*.mocks.*`、`*.fixture.*`、`*.fixtures.*`(`.ts` / `.tsx` / `.mts`)与测试文件一样不扫(内置版与独立版都是)。
- 登记:在 `shotgun-owners.json` 顶层加可选的 `"noise"` 数组,每条二选一,`reason` 必填(写明为什么不是业务规则):

```json
{
  "rules": [],
  "noise": [
    {"values": ["web", "dingtalk"], "reason": "来源标识,只用于显示分流"},
    {"clone": "frontend/src/form-helpers.ts::pick", "reason": "通用取值小工具"}
  ]
}
```

  `noise` 与 `exclude` 不同:`exclude` 整个文件不扫(陈列站之类),`noise` 只忽略指定的取值集合 / 函数并写明理由,文件其余部分照扫。

  - `values`:这组取值(字符串 / 数字,≥ 2 个不同值,顺序无关;全是数字的集合检测器本来就不认,只会提示没有出处)在哪里出现都不报 `shotgun-valueset`。
  - `clone`:`相对登记表目录的路径::函数名或 类.方法`(写克隆提示里的函数名);该函数连同嵌套在里面的函数不当 `shotgun-clone` 的成员;一组里登记到只剩一个文件,这组就不报。.py 目标只给 Python 侧用,反之亦然。
  - 硬失败(`shotgun-registry`):缺 `reason` / 为空、不认识的字段、`values` 与 `clone` 都写或都没写、`values` 不合口径、`clone` 路径不合规或缺 `::函数名`、`clone` 文件不存在或函数名(最后一段)不在文件里(陈旧登记;Python 目标在 EasyFrame 侧按语法树严格查)、`values` 与某条属主规则的取值集合相同(业务规则不能登记成噪声)。
  - 只提示:登记的 `values` 在本次扫描的 TS 代码的判定位置一处也没出现(共享登记表,只用于 Python 侧时可忽略)。
- 先剔噪声、再看豁免:噪声组里的豁免不算「在用」。通过时摘要在豁免数之后总打印「检测器噪声忽略 N 处(内置 a / 登记 b)」(0 也打印):跨 ≥ 2 个文件的噪声取值集合按所在文件数计,克隆按被剔除的成员数计,内置与登记都命中算内置。

### 评审候选(仅供评审)

最后一节「霰弹候选(仅供评审)」不判定、不进基线,只列与本次改动文件有关的条目(相对 `git merge-base HEAD origin/main`,没有就用 `main`,再没有就用 `HEAD`,再加未提交与未跟踪的文件,中文文件名照常;没有 git 就不打印),最多 30 行、涉及文件多的在前:`.prop === "字面量"` / `!==` 比较出现在 ≥ 5 个文件;常量标签映射对象(≥ 3 组 键 = 常量)在 ≥ 2 个文件里各写一份。评审时看一眼是否该收拢。

### 缓存

逐文件特征缓存在 `$XDG_CACHE_HOME/quality-gates-shotgun/<sha1(仓库根)>-ts.json`(没设就是 主目录`/.cache/…`),按路径 + 大小 + 修改时间 + 函数体下限命中,整份缓存带工具戳(提取器源码哈希、单文件版取自身哈希 + typescript / node 主版本),坏了或戳不符自动重建,几次运行的条目合并保存(只丢已删除的文件);`--no-cache` 同样不用它。大型仓库(约 3000 个文件)冷跑约 6 s、热跑 < 1 s。

### 没升级到 0.101 的宿主怎么接

旧版本 EasyUI(0.64–0.93)的宿主,以及不使用 EasyUI 的独立 TS 仓库,不必为了这道门禁升级:EasyUI 随包带一个**自包含单文件** `dist-tools/shotgun-check.mjs`(只 import node 内置模块;`typescript` 取宿主自己的),口径与上面完全相同,只多一份独立基线。

1. 复制进宿主(拒绝覆盖不是本工具生成的同名文件;会先核对头部 sha 与正文):`bash <EasyUI 仓库>/scripts/vendor-shotgun.sh scripts/vendor/shotgun-check.mjs`(从 tgz 里取:`node_modules/@easy-enterprise/ui/scripts/vendor-shotgun.sh`,需升到带此文件的版本)。
2. 接进已有的 lint / smells 脚本,**不加新命令**,链在最后一句:

```json
"smells": "easyui-check-smells --config eslint.config.mjs --targets app components lib --baseline .code-smells-baseline.json && node scripts/vendor/shotgun-check.mjs --targets app components lib",
"smells:update": "easyui-check-smells --config eslint.config.mjs --targets app components lib --baseline .code-smells-baseline.json --update && node scripts/vendor/shotgun-check.mjs --targets app components lib --update"
```

   宿主没有 `easyui-check-smells` 时,`smells` 就只剩后半句;已有自己的 lint 脚本就写成 `"lint": "<原来的> && node scripts/vendor/shotgun-check.mjs --targets src"`。
3. 第一次跑会提示缺基线(退出码 `2`):`node scripts/vendor/shotgun-check.mjs --targets … --update` 冻结存量,生成 `.shotgun-baseline.json`(只含三条霰弹规则,只准变小),与代码一起提交。以后新增一份重复即失败,输出的位置与改法同上。

选项:`--baseline <文件>`(默认 `.shotgun-baseline.json`;不能指向还管着别的规则的基线)、`--update`、`--no-cache`、`--test-pattern <正则>` 可重复(追加「不扫」的路径,默认已排除 `*.test.* / *.spec.*`、`__tests__/`、`test(s)/`、`e2e/`、`*.d.ts`、`generated/`,以及内置的测试辅助文件)、`--exclude <路径片段>` 可重复(相对路径里含这一段的文件不扫,相当于宿主 lint 的 ignores)。登记表 `shotgun-owners.json`、豁免注释、评审候选都与内置版相同。宿主里没有 `typescript` 时退出码 `2`,不会静默放行。

文件头部写着 EasyUI 版本与正文的 sha256,宿主测试可以三行核对没被手改:

```js
const text = readFileSync("scripts/vendor/shotgun-check.mjs", "utf8");
const [head, body] = text.split(/^\/\/ ==== body ====\n/m);
expect(createHash("sha256").update(body).digest("hex")).toBe(/body-sha256: ([0-9a-f]{64})/.exec(head)[1]);
```

升级就是重新跑一次 `vendor-shotgun.sh`;EasyUI 一侧改了霰弹源码要跑 `pnpm build:shotgun` 重新生成并提交(`scripts/shotgun-standalone.test.mjs` 会在产物过期时失败)。以后宿主升到 0.100+ 就换回 `easyui-check-smells`:把独立基线里的 `files` 并进主基线再删掉独立文件与 vendor 副本。

## 宿主怎么接

`eslint.config.mjs`:片段放最后,parser、globals、ignore 沿用宿主的 base config;前面必须有人注册 `@typescript-eslint` 插件(`next/typescript` 或 `typescript-eslint` 的任一 configs 都算)。

```js
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import smells from "@easy-enterprise/ui/eslint-smells";

export default [...nextVitals, ...nextTs, ...smells];
```

`package.json`:

```json
{ "scripts": { "lint": "next lint && easyui-check-smells --config eslint.config.mjs --targets src app --baseline .code-smells-baseline.json" } }
```

首次落地先加 `--update` 把存量冻结进基线并提交。CLI 参数:

- `--config <path>`:宿主的 eslint config(必须是展开了本片段的那份);
- `--targets <dir…>`:扫描目录,显式列举,不要写 `.`;每个路径先校验存在性,不存在退出码 `2`;
- `--baseline <path>`:基线 JSON,默认 `.code-smells-baseline.json`;
- `--update`:重写基线(只准变小);
- `--no-cache`:关掉 eslint 缓存(默认开,落在 `node_modules/.cache/easyui-check-smells/`)。`--update` 与设了 `CI` 环境变量时自动不用缓存:字段组件识别要读被导入的文件、`no-unknown-class` 要读 css,这些依赖不在 eslint 缓存指纹里。改了字段包装组件 / css / 升级库之后想确认,加 `--no-cache`。

带值的开关(`--config` / `--targets` / `--baseline` / `--cwd`)缺值同样是 `2`。退出码:`0` 通过 / `1` 有回退 / `2` 无法判定(eslint 解析失败、缺基线、参数错、target 不存在)。判定不了一定炸,不当零违规。

## 棘轮规则(只准变好)

基线不存行号,比对前按数值降序归一化。key 分两种:

| 规则 | 基线 key | 值 |
| --- | --- | --- |
| `complexity`、`max-lines-per-function` | `文件::<函数名>`;匿名函数是 `文件::<anonymous>#<该文件内匿名违规的序号>` | 该函数的数值 |
| `max-lines`、`file-sloc` 等文件级指标 | `文件` | 数值列表 |

函数级规则按符号分桶,避免「删一个复杂函数、另一个更复杂」在数组里互相抵消:

- 某个符号消失(删除 / 改名 / 修好)→ 不算回退,只提示可以收紧;
- 基线里没有的符号出现违规 → 红;同一符号数值变大 → 红;
- 新文件出现违规、某 key 某规则违规条数变多、既存违规的数值变大 → 红;
- 优于基线 → 绿,并提示可以 `--update` 收紧;基线里的文件已不存在 → 死 key,只提示收紧;
- `--update` 先按现有基线判定,**有回退就拒绝写**,所以基线只可能变小。

存量欠账只能通过重构变小,不改阈值、不手改基线数字。EasyUI 自己的存量冻结在 `.code-smells-baseline.json`。

### 新规则怎么纳入(基线的 `rules` 字段)

`--update` 把本基线管辖的规则名单写进 `rules`(`TRACKED_RULES` + `file-sloc` + 霰弹门禁三条规则)。比对时只判名单里的规则;名单外的新规则只报「基线尚未纳入的新规则:… N 条」,不判回退、不挡门禁。没有 `rules` 字段的旧基线按 `LEGACY_BASELINE_RULES` 处理。宿主升级 EasyUI 后照常跑门禁,看清新规则的存量条数,确认后跑一次 `--update`,从此按棘轮判;`--update` 对旧规则仍先判回退,不能借新规则洗白旧欠账。

## 本仓门禁

门禁在本地运行,发版前必须通过 `pnpm gates`(覆盖下表除仅本地的 `visual` / `dingtalk` 外的全部检查,含体积 / 打包 / CHANGELOG / 几何回归);`.github/workflows/gates.yml` 仅保留为手动触发的工作流与检查清单。

| 门禁 | 命令 | 判定 |
| --- | --- | --- |
| 坏味道棘轮 | `pnpm lint` | 扫描 `src scripts gallery/src gallery/tests gallery/scripts` |
| 测试写法 | `pnpm test:lint` | `easyui-check-test-lint` 扫本包测试与测试辅助,对 `.test-lint-baseline.json` 只减不增,见上文「测试写法门禁」 |
| 类型检查 | `pnpm typecheck` | `tsconfig.json`(strict)、`tsconfig.type-tests.json`、`gallery` |
| 单元 / 行为测试 | `pnpm vitest run` | 含陈列站覆盖率检查:每个导出组件必须有陈列页或写明豁免原因 |
| 公共 API 快照 | `pnpm api:check` | `api-surface.json` 与源码导出一致;变了先 `pnpm api:surface` 再写 CHANGELOG |
| 入口扇出 | `pnpm fanout:check`(vitest 里的 `scripts/entry-fanout.test.mjs` 同一检查) | `scripts/entry-fanout-budget.json` 里的轻入口触达的源文件数不超上限、不碰列出的第三方包;超了给出最该切的边。`pnpm fanout [入口…]` 看现状,`--union` 算合并闭包,确需变大用 `node scripts/entry-fanout.mjs --update` 并写明原因 |
| CHANGELOG | `pnpm changelog:check --base <ref>` | `src/**`(非测试)、`theme.css`、`api-surface.json` 等公共契约有改动而 `CHANGELOG.md` 未改 → 失败 |
| 体积预算 | `pnpm bundle:check` | 各入口 gzip 不超 `gallery/scripts/bundle-budgets.json`;依赖规则在 `gallery/scripts/bundle-rules.json`:非 antd 入口不得牵连 antd / dayjs,非富文本入口不得牵连 tiptap;`forbiddenModules` 按入口检查首屏静态图(动态 `import()` 的 chunk 不计) |
| 打包验收 | `pnpm pack:check` | 见 [`DISTRIBUTION.md`](DISTRIBUTION.md) |
| 几何回归 | `pnpm gallery:build && pnpm --dir gallery exec playwright test --project=alignment` | 陈列站每页 × 全部六档 `ALIGNMENT_VIEWPORTS`(1440、1024 窄轨、1024 钉住侧栏、720、600 触屏、390);仅 1440 / 390 为 `audits: "full"`(全部规则),其余 `"core"`(几何类不变量 + 横向滚动 + 手机项);`page-width`(0.70)在 ≥ 1024 的视口两档都跑,模板页的演示框是 `main.easy-workspace`,据此量模板占满工作区。违规直接失败;规则清单见 [`testing.md`](testing.md) |
| 截图回归(仅本地) | `pnpm --dir gallery exec playwright test --project=visual` | 基线在 `gallery/tests/__screenshots__/linux/`;有意改版后 `--update-snapshots` 并逐张核对。基线依赖本机字体与 Chromium 版本,仅在本机运行 |
| 钉钉 UA 模拟(仅本地) | `pnpm --dir gallery exec playwright test --project=dingtalk` | 关键页 × 钉钉 iOS / Android UA、触屏 + DPR 2–3:几何巡检零违规、命中区 ≥ 44×44、视口截图比对。不替代真机,发版前按 [`DINGTALK-DEVICE-CHECKLIST.md`](DINGTALK-DEVICE-CHECKLIST.md) 实机走一遍 |

`control-text-vertical` 量的是字形而不只是行盒,与巡检机器的字体有关:行盒已居中时字形仍会随字体度量偏 1–2px,2px 的上限为此保留。巡检与截图机器建议安装 Noto Sans CJK SC。

## 本地门禁

- `pnpm gates`(= `bash scripts/gates.sh --full`):发版前一次全量检查,并行跑 smells、test-lint、`api:check`、typecheck、vitest、`bundle:check`、`pack:check`、`changelog:check` 与全量几何巡检(`alignment` 一路:先 `pnpm gallery:build`,再 `playwright test --project=alignment`)。耗时取决于最慢的一路:几何巡检含构建约 3–5 分钟,vitest 全量 5–6 分钟量级,总墙钟约 6–8 分钟(有 `testq` 排队时更久);日常用 `pnpm gates:changed`。
  - `changelog:check` 基线缺省取 HEAD 可达的最近 `v*` 标签,`GATES_CHANGELOG_BASE=<ref>` 覆盖;没有标签也没设时明说跳过。它只比较已提交的差异,不看工作区,所以要在提交后(或至少 CHANGELOG 与改动同批提交)再看它的结论。
  - `alignment` 通过且工作区在巡检期间没变化时,写发版印章 `node_modules/.cache/easyui-gates/alignment-<树哈希>.ok`(树哈希 = 工作区内容的 git 树,提交这批内容后等于 `HEAD^{tree}`)。`pnpm release:pack` 按 `HEAD^{tree}` 核对印章,见 [`DISTRIBUTION.md`](DISTRIBUTION.md)。
  - 浏览器端口 5177 固定:同机多个工作树的几何巡检经 `flock`(`${XDG_CACHE_HOME:-$HOME/.cache}/devtest-ports/5177.lock`)串行;巡检以预览模式起服务(`CI=1`),端口被别的 `pnpm dev` / 预览占着会直接报错,不会测到别人的构建。
  - 应急开关 `GATES_SKIP_ALIGNMENT=1`:跳过几何巡检,汇总里以 `[SKIP] alignment` 加醒目提示标出,不写印章,`release:pack` 仍会拒绝。仅限应急。
- `pnpm gates:changed`(= `bash scripts/gates.sh --changed [<ref>]`,缺省对比 `HEAD`):开发内循环。只在改动文件上跑 smells 与 test-lint(扫描器或其基线有改动时 test-lint 全量扫描),`tsc`(整个工程,增量),`vitest related`(改动的源码与测试,一次调用),`api:check` 仅在公共入口、被它再导出的文件或 `data-part` 值变化时跑。遍历源码树的测试(`gates-select.mjs` 的 `TREE_SCANNERS`),以及用 fs 读文件或 spawn 脚本而不 import 的测试(文件名出现在测试源码里的 css / md / mjs / ts(x) 读者,含 `UI-RULES.md`)依赖图看不到,命中扫描范围就补跑。陈列站或视觉源码(`primitives` / `table` / `shell` / `enterprise` / `templates` / `antd` / `charts` / `watermark` 等)有改动时,多并行一路全量几何巡检(`alignment`,约 2–3 分钟,不裁剪页面:改动到页面的映射不可靠,页数少、并行跑得动),`gallery/tests/*.spec.ts` 有改动时仍只打印该用例的 Playwright 命令。不跑 `bundle:check` / `pack:check` / `changelog:check`,这些只在 `pnpm gates` 里。`package.json`、lockfile、vitest / tsconfig / eslint 配置、`gallery/vite.config.ts`、`gallery/playwright.config.ts`、`check-smells.mjs`、`.github/workflows` 或有源码被删除时自动转全量。
- `bash scripts/gates.sh --failed`:只重跑上一次 vitest 失败的测试文件。每次运行把 JSON 报告写到 `node_modules/.cache/easyui-gates/last-vitest.json`,下一次运行会覆盖它;上一次失败却没有逐文件记录(启动 / 收集阶段出错)时退出码 2,提示重跑完整门禁。
- 有 `testq` 时,vitest 与几何巡检的 worker 数由本机调度器 `testq` 按全机预算授予(巡检 `--want 12`);没有 `testq` 时 vitest 封顶 4、巡检用 Playwright 缺省 4。
- `bash scripts/gates.sh --list`:只打印判定,不执行。
- 门禁在本地运行:发版前必须通过 `pnpm gates`,并由 `pnpm release:pack` 核对发版印章。
