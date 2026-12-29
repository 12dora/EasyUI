# PDF 预览(`@easy-enterprise/ui/pdf`)

`PdfPreview` 是 PDF 的预览外框:单页画布 + 工具栏(翻页 / 缩放 / 适合宽度 / 宿主动作),触屏横滑翻页。不进根入口。
可选能力:文本层(选中、复制)、查找(命中计数、上一个 / 下一个、带入检索词)、连续滚动、缩略图栏;缺省全关。
全屏(工具栏按钮 / `f`)缺省开启,浏览器支持元素全屏才显示,`fullscreen={false}` 关闭。

## 不依赖 pdf.js

库**不依赖** `pdfjs-dist`(也不是 peer)。宿主注入加载器,库只按 `PdfjsLike` 结构调用(`getDocument → promise → numPages / getPage → getViewport / render`),`pdfjs-dist` 4.x / 5.x 的模块对象可直接传入。门禁:`gallery/scripts/bundle-rules.json` 禁止 `./pdf` 牵连 `pdfjs-dist`、antd、next。

```tsx
import { PdfPreview } from "@easy-enterprise/ui/pdf";

// 钉钉等旧 WebView 缺 Promise.withResolvers,用 legacy 构建。
const loadPdfjs = () => import("pdfjs-dist/legacy/build/pdf.mjs");
const workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();

<PdfPreview
  source={{ url: signedUrl }}
  loadPdfjs={loadPdfjs}
  workerSrc={workerSrc}
  className="h-[70vh]"
  testId="contract-pdf"
  renderActions={() => <Button href={signedUrl} target="_blank" rel="noopener" variant="ghost" size="sm">下载</Button>}
/>
```

- `source`:`{ url }`(签名地址)或 `{ data }`(受保护文件由宿主先取字节)。`data` 每次打开都复制一份(pdfjs 会分离原 buffer),重试照常可用。
- `loadPdfjs` / `workerSrc` 取最新值、不作依赖:内联箭头函数不会重新打开文档;`url` / `data` 引用变化才重开。
- `workerSrc` 给了才写入 `GlobalWorkerOptions.workerSrc`(值变化才写)。
- pdfjs-dist 5.x 的模块对象(含 `TextLayer` 类)按类型可直接传入,无需适配层:`PdfjsRenderParams.canvas` 为 `HTMLCanvasElement | null`(5.x 的 `render` 要求该字段),`PdfjsLike.TextLayer` 的类型是 `PdfjsTextLayerClass`(构造参数写成 `never`,接住 pdf.js 自己的 `TextLayer` 类;库只交入 `getTextContent()` / `getViewport()` 的原样结果)。`src/pdf/pdfjs-like.types.test.ts` 用 pdfjs-dist 5.7 的真实类型钉住这一点。

### 占满剩余高度(`fill`)

阅读页(整屏只有一份 PDF)给 `fill`:外框 `flex-1 min-h-0` 占满父容器剩余高度,内容区在其中滚动,不必再算 `h-[calc(100dvh-…)]`。父容器须是定高的纵向 flex:

```tsx
<WorkspaceFrame kind="fill">
  <PageHeader title="合同正文" />
  <PdfPreview fill source={{ url }} loadPdfjs={loadPdfjs} onReachedEnd={markRead} testId="contract-pdf" />
</WorkspaceFrame>
```

不给 `fill` 时高度由 `className` 给(如 `h-[70vh]`),内容区最小 20rem。

## 全屏(`fullscreen`)

工具栏右侧(宿主动作之后)有图标按钮「全屏」/「退出全屏」(悬停提示与读屏名同文案),焦点在预览内、不在输入框里时单按 `f` 同样切换。实现是对**外框**调浏览器 Fullscreen API(`requestFullscreen()`),不是 `fixed inset-0`:`easy-workspace` 里的 `fixed` 只盖工作区,不能铺满屏幕。

- 状态跟随 `fullscreenchange`(`document.fullscreenElement === 外框`):Esc、系统手势退出时按钮与外框状态同步,退出后焦点回外框。别的元素在全屏时本外框不算全屏。
- 全屏中外框 `data-fullscreen="true"`:去圆角与边框,底色用主题表面(`bg-paper`),不露出浏览器的黑色 backdrop;内容区占满工具栏之下的剩余高度。适合宽度由内容区尺寸观察驱动,进出全屏自动重算;手动缩放保持不变。
- `document.fullscreenEnabled` 为 false(如 iPhone Safari)时不显示按钮、`f` 不响应。`fullscreen={false}` 同样关掉(宿主自己管全屏时)。缺省 true。
- Esc:全屏中 Esc 由浏览器用来退出全屏,页面通常收不到这次按键(行为因浏览器而异),库不拦截也不模拟。非全屏时查找栏的 Esc 层栈不变(先关查找栏);全屏中查找栏要关,点其 × 或工具栏「查找」按钮。
- 全屏中只显示外框内的内容:挂在 `body` 门户里的浮层(Dialog、下拉)在全屏中看不到,`renderActions` 里要弹层的动作须自行考虑。
- 全屏请求被浏览器拒绝(无用户手势、权限策略)时保持原状,不报错。外框卸载时仍在全屏则自动退出。

## 文本层与查找(`textLayer` / `find` / `initialQuery`)

```tsx
<PdfPreview
  source={{ url: signedUrl }}
  loadPdfjs={loadPdfjs}
  workerSrc={workerSrc}
  initialQuery={keyword}   // 检索页带过来的关键词:打开即定位第 1 处
  thumbnails
  fill
  testId="patent-pdf"
/>
```

- `textLayer`:用宿主注入模块里的 `TextLayer`(pdfjs-dist 4.x / 5.x 自带)在画布上盖一层透明文字,可选中、复制、浏览器查找。文本层定位所需的样式由组件自动引入(`src/pdf/pdf-text-layer.css`,`.easy-pdf-text-layer`),宿主无需额外 import,**不必**再引 `pdfjs-dist/web/pdf_viewer.css`(pdf.js 量字用的 `canvas.hiddenCanvasElement` 也已隐藏);容器上同时写 `--scale-factor`(4.x)与 `--total-scale-factor`(5.x)。注入的模块没有 `TextLayer`、页面没有 `getTextContent` 时只画画布,不报错。选中文字时前景保持透明、只画半透明底色(`.easy-pdf-text-layer ::selection`,颜色取主题令牌 `--amber`):UA 默认把选区前景改成 `HighlightText`,透明字会变成实色叠在画布字形上,出现「选中文字两份」。文本层容器的 `--scale-round-x/y` 固定 `1px`:pdf.js 把容器宽高向下取整到它,而画布 CSS 尺寸恒为整数像素,两者逐像素一致,与 `devicePixelRatio` 无关。有文本层时页框是 `role="group"`(名称「第 N 页」,里面的文字可读),没有时仍是 `role="img"`。
- `find`:工具栏多一个「查找」(放大镜)按钮,外框内 Ctrl/⌘+F 打开查找栏并聚焦。输入即找(按需逐页 `getTextContent`,按文档缓存、分批提交,前面的页先出命中;命中按「页 + 查询词」缓存,只查新取到的页);Enter / Shift+Enter、F3 / Shift+F3、按钮 上一个 / 下一个(循环);Esc 或 × 关闭,焦点回外框,高亮清掉(Esc 走库的 Esc 层栈:焦点在查找栏内(输入框或其按钮)时它在栈顶,放在 Dialog / SlideOver 里也只关查找栏,再按一次才关外层)。跳到别页的命中会翻页,当前处滚到内容区中间(只滚内容区,不带动页面)。`find` 隐含 `textLayer`。
- pdf.js 每页最多画 10 万个文字项(`MAX_TEXT_DIVS_TO_RENDER`),超出部分没有文本层 span:这些命中照常计数、能跳到所在页,只是标不出高亮。
- 匹配口径:NFKC 折叠(全角 / 半角)、不区分大小写;挨着中日韩字符的空白(PDF 抽字常见的字间空格、排版换行)一律不计,其余连续空白算一个空格,查询词同样处理。每处单独计数(「热管热管」算两处)。命中跨行、跨字体时逐项标出。
- 计数:未定位「27 处」→ 第一次「下一个」后「3/27」;逐页取字期间且尚无命中显示「正在查找」;取完仍无命中「无匹配」。
- `initialQuery`:打开查找栏、带入该词,找到第 1 处即自动定位;换值重新带入。给了即视为 `find`。
- 纯函数 `pageTextOf` / `compactText` / `findInPage` / `findInDocument` / `stepMatch` 同入口导出,宿主可在服务端或自建阅读器复用同一口径。

## 连续滚动(`scrollMode="continuous"`)与缩略图(`thumbnails`)

**两者都要求外框定高**:给 `fill`(父容器是定高纵向 flex),或 `className` 给高度(如 `h-[70vh]`)。外框随内容撑高时内容区不滚,「只画视口附近的页」失效(全部页都会画)、缩略图栏也不滚;开发期内容区比窗口还高时 `console.warn` 一次。

- `scrollMode="continuous"`:全部页上下排开,占位槽按各页自己的尺寸(打开后逐页取页代理量尺寸,不渲染,分批提交;未量到的按第 1 页);只给视口上下各一屏内的页取代理、画画布与文本层(IntersectionObserver;没有它的环境全部画)。适合宽度按**全文最宽的一页**算,滚到宽窄不同的页缩放不跳。滚动时页码跟着变(顶边越过视口上方三分之一处的最后一页,滚到底算最后一页),`onPageChange` / `onReachedEnd` 照常;工具栏 / 键盘 / 查找翻页把该页滚到顶。缩放、容器变宽变窄(适合宽度重算)时停在原处:按「当前页 + 页内比例」换算回滚动位置。单页模式的横滑翻页在连续模式下关闭(竖向滚动即翻页)。
- `thumbnails`:内容区左侧缩略图栏(宽 96px,每张按自己那页的宽度缩放,横版页不撑出栏;只画栏里看得见的页),点击 / Enter 翻页,当前页 `aria-current="page"` 并滚进栏的视野;外框窄于 640px 时不显示。
- 查找跳转只在新的一次跳转时把当前处滚到内容区中间;缩放、重画文本层、连续滚动里页面重挂都不会再滚回去。换 `source` 后计数回到未定位。

## 行为

| 项 | 规则 |
|---|---|
| 页码 | `page` + `onPageChange` 受控,或 `defaultPage` 非受控;越界钳制到 `[1, numPages]` |
| 缩放 | 缺省适合宽度(`useElementSize` 跟随内容区宽度);放大 / 缩小走档位 50–300%,100% = 实际大小(96/72) |
| 键盘 | 焦点在外框内:PageUp/PageDown(←/→)翻页,`+`/`-` 缩放,`f` 全屏(浏览器支持且 `fullscreen` 未关时);输入框内、带 Ctrl/Meta/Alt 不拦截 |
| 触屏 | 内容区单指横滑翻页:左滑下一页、右滑上一页;水平位移 ≥ 48px 且明显大于竖直位移(判定函数 `swipeDirection`);双指缩放、放大后可横向平移时不翻页 |
| 就绪 | `onReady()`:打开的文档第一次画出页面时调一次(重试重开后重新计),如此后才放开「确认」;失败走 `onError` |
| 读完 | `onReachedEnd()`:翻到最后一页时调一次(每份打开的文档一次,单页文档打开即调;重试重开后重新计),如标记「已读完」 |
| 无障碍 | 可聚焦外框是 `role="region"`,名称缺省 `labels.previewLabel`(「PDF 预览」),`aria-label` 覆盖 |
| 渲染 | 按设备像素比画到新画布、画完再替换(不闪白),画布像素不超过 16.7M;换页 / 缩放 / 卸载时取消渲染任务,卸载 / 换文档时销毁加载任务 |
| 加载 | 骨架(`role=status`,读屏念 `labels.loading`) |
| 失败 | 打开或渲染失败:错误提示 + 「重试」,并调 `onError`(如签名过期由宿主换地址) |
| 动作 | `renderActions({ page, numPages })` 渲染在工具栏右侧(下载、新窗口打开),按钮由宿主自备 |
| 查找键盘 | `find` 时:外框内 Ctrl/⌘+F 打开查找;查找栏开着时 F3 / Shift+F3 下一个 / 上一个;查找框内 Enter / Shift+Enter 同效,Esc 关闭 |

文案目录 `PDF_PREVIEW_LABEL_CATALOG`(zh-CN / en,`labels` 逐键覆盖、`locale` 指定语言):PDF 预览(外框名称)、上一页、下一页、`{page} / {pages}`、放大、缩小、适合宽度、全屏、退出全屏、`第 {page} 页`、正在打开 PDF、无法打开 PDF、重试;查找、在文档中查找、上一个、下一个、`{current}/{total}`、`{total} 处`、无匹配、正在查找、关闭查找、页面缩略图。

testId:根 `${testId}`(不给则整组不写 test id);`-toolbar` `-prev` `-next` `-counter` `-zoom-out` `-zoom` `-zoom-in` `-fit` `-fullscreen` `-actions` `-viewport` `-page` `-loading` `-error` `-retry`;查找 `-find` `-find-bar` `-find-input` `-find-counter` `-find-prev` `-find-next` `-find-close`;连续滚动 `-pages` `-slot-<页>` `-page-<页>`;缩略图 `-thumbnails` `-thumb-<页>`。

data-part:外框 `pdf-preview`(全屏中带 `data-fullscreen="true"`)、工具栏 `pdf-toolbar`、内容区 `pdf-viewport`、查找栏 `pdf-find-bar`、文本层 `pdf-text-layer`(命中 `pdf-hit`,当前处带 `data-active`)、连续滚动页列 `pdf-pages`、缩略图栏 `pdf-thumbnails`、缩略图 + 内容区一行 `pdf-body`。

## 不做

笔记 / 批注层、逐页阅读进度上报(只有 `onReachedEnd`)、授权、页码输入框、区分大小写 / 整词 / 正则查找、旋转——留宿主或后续版本。纯函数(`clampPage`、`stepZoom`、`fitWidthPercent`、`cssScaleOf`、`canvasPixelRatio`、`pdfKeyAction`、`swipeDirection`)同入口导出,宿主自建阅读器可复用。

## 资源地址(`resources`)

pdf.js 解码扫描件里的 JBIG2 / JPEG 2000 图像要 wasm(`wasmUrl`),中日韩 CID 字体要 cMap(`cMapUrl` + `cMapPacked: true`),
标准 14 字体与 ICC 色彩配置分别是 `standardFontDataUrl` / `iccUrl`。宿主把 pdfjs-dist 的 `wasm/`、`cmaps/`、`standard_fonts/`、
`iccs/` 复制为静态资源(地址以 `/` 结尾)并传 `resources`;CSP `script-src` 加 `'wasm-unsafe-eval'`(只放行 wasm 编译)。
缺 `wasmUrl` 时这类页面画成空白,控制台有「JBig2 failed to initialize」。
