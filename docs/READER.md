# 长文阅读(`@easy-enterprise/ui/reader`)

`DocumentReader` 读分节的长文(专利的摘要 / 权利要求 / 说明书,制度、合同正文):左侧分节目录、原文 / 译文 / 对照、命中高亮与「3/27」上一个 / 下一个、权利要求号与从属缩进。不进根入口,不牵连 antd / pdf.js。桌面版式(对照两列在工作区窄于 ws-md 时上下堆叠)。

```tsx
import { DocumentReader, type DocumentSection } from "@easy-enterprise/ui/reader";

const sections: DocumentSection[] = [
  { key: "abstract", title: "摘要", paragraphs: [{ id: "ab-1", text: "本发明公开了一种热管散热器结构……" }] },
  {
    key: "claims",
    title: "权利要求",
    paragraphs: [
      { id: "cl-1", kind: "claim", text: "一种热管散热器的制备方法,其特征在于……" },
      { id: "cl-2", kind: "claim", dependsOn: [1], text: "根据权利要求1所述的制备方法,其特征在于……" },
    ],
  },
];

<DocumentReader
  sections={sections}          // 请保持稳定引用(useMemo / 来自查询缓存)
  translation={translated}     // 同形,按段落 id 对齐;不给则不显示切换
  mode={mode}
  onModeChange={setMode}
  highlight={["热管散热器"]} // 或宿主算好的区间,见下
  lang={{ original: "en", translation: "zh-CN" }}
  idBase="patent-CN118765432A"
  testId="patent-reader"
/>
```

## 数据

| 字段 | 说明 |
|---|---|
| `sections[].key / title / paragraphs` | 分节;`key` 用于目录锚点、testId 与译文标题对齐 |
| `paragraph.id / text` | 段落;`id` 在全文唯一(译文按它对齐,锚点 `#${idBase}-p-${id}`) |
| `paragraph.html` | 宿主**已清洗**的 HTML(上下标、表格);`text` 必须等于它的纯文本,命中区间按 `text` 计。库不做清洗 |
| `paragraph.kind: "claim"` | 权利要求:左侧显示号码(`claimNumber`,缺省按本节出现顺序);`dependsOn` 引用的号码决定缩进层级(引用链深度,最多 3 级) |
| `paragraph.notes.original / translation` | 段落标注 `{ label, tone?: "neutral" \| "warning", title? }`,见下「段落标注与动作」 |
| `translation` | 与原文同形;缺某段时译文模式显示原文并标「暂无译文」,对照模式右列只写「暂无译文」 |

## 命中

- `highlight: string[]`:组件自己找,口径同 `HighlightText` / `highlightRanges`(NFKC 折叠、不区分大小写、多个词取并集,相邻命中并成一处)。
- `highlight: DocumentHitRange[]`:检索引擎返回的偏移 `{ paragraphId, start, end, side? }`(`side` 缺省原文),越界截掉、空区间丢弃,同段同侧**重叠**的区间先合并再编号(多个词分别返回的偏移常有重叠,不合并会把一处数成两处;仅首尾相接的不合并)。
- 序号按阅读顺序:段落自上而下,对照模式同一段先原文后译文。计数先报总数「27 处」,第一次「下一个」定位到第 1 处后显示「1/27」;上一个 / 下一个循环。当前处铺浅底 + 描边,滚到滚动区中间。
- 键盘:用户点按或聚焦过阅读器内部后,F3 / Shift+F3 = 下一个 / 上一个(拦下浏览器的「查找下一个」);点到外面后交还浏览器。
- 内容相同的新数组(宿主每次渲染重建)不重算、不把当前处拨回第 1 处;换关键词、换显示方式回到未定位。
- 宿主要在页签上显示命中数时用同入口的 `collectHits({ sections, translation: indexTranslation(t), mode, highlight }).total`,与组件同一口径。

## 长文

段落总数超过 `virtualizeAfter`(缺省 300,`DOCUMENT_READER_VIRTUALIZE_AFTER`)时每段加 `content-visibility: auto`:视口外的段落跳过排版与绘制,DOM 完整保留 —— 整段选中复制、浏览器 Ctrl+F、读屏顺读、锚点跳转都照常。不用窗口化(只挂可见行)是有意的:那样复制会断、目录锚点与浏览器查找找不到未挂载的段落。

## 段落标注与动作

机器翻译的段落要能逐段标记、逐段处理:

```tsx
const paragraphActions = useCallback(
  (paragraph: DocumentParagraph, side: DocumentSide): readonly ReaderParagraphAction[] =>
    side === "translation" ? [{ key: "retranslate", label: "重新翻译", onSelect: (p) => retranslate(p.id) }] : [],
  [retranslate],
);

<DocumentReader sections={sections} translation={translated} paragraphActions={paragraphActions} />
```

- **标注** `notes`:原文侧读原文段落的 `notes.original`;译文侧先读译文段落的 `notes.translation`,没有再读原文段落的(挂在哪份数据上都行)。译文缺失(回落原文 /「暂无译文」)时译文侧不标。显示在该侧列右栏首行:`warning` 琥珀浅底(如「待复核」),缺省 `neutral` 淡字(如「机译」来源);`title` 悬停可见。标签 ≤ 4 个汉字。
- 标注**不在文字流里**:文字由 CSS `content` 画出(`select-none`),整段**选中复制**、浏览器查找、命中计数都不含它。读屏按阅读顺序读它(`role="img"`,名称 = `label`),该侧「⋯」经 `aria-describedby` 也读出它。有 `title` 时标注外包 `HoverCard`:悬停 / 聚焦(可 Tab 到)/ 点按都显示 `title`,读屏作为描述读出。注意 HoverCard 的描述节点(`hidden`)在 DOM 里:宿主若用 `textContent` 取全文会带上 `title`,取全文请用自己的数据而不是 DOM。
- **动作** `paragraphActions(paragraph, side)`:每段每侧返回菜单项 `{ key, label, onSelect(paragraph, side), disabled?, reason?, danger? }`,空数组不渲染「⋯」。`paragraph` 恒为 `sections` 里的原文段落(id 稳定)。触发器是库的 `ActionMenu`(读屏名「段落操作：权利要求第 2 段译文」—— 节标题 + 节内序号(权利要求取号)+ 侧,文案键 `paragraphActions` 含 `{section}` `{index}` `{side}`;portal 到 body,↑↓ / Home / End / 空格 / Esc,关闭后焦点回触发器;置灰项给 `reason` 时悬停与点按说明原因)。
- 「⋯」在列右栏常驻占位,细指针下悬停 / 焦点进入该列才显示(只改透明度,不挪版式),菜单打开时保持;粗指针(触屏)常显。菜单在首次悬停 / 聚焦 / 按下时才挂载(长文每段只有一枚轻量按钮)。
- 每个「⋯」是一个 Tab 停靠点:对照模式两侧都给动作时 300 段就是 600 个。只在需要的一侧给动作(机器翻译场景只给译文侧,原文侧返回 `[]`)。
- 给了 `paragraphActions` 时每列恒留「⋯」槽位(宽 1.5rem),某段动作有无变化不挪正文、不重挂正文。不要在 `onSelect` 里把本段最后一项动作拿掉(触发器消失,焦点会落到页面):改为保留置灰项(带 `reason`,如「已复核」)。
- 请用 `useCallback` 保持 `paragraphActions` 引用稳定:段落按引用 memo,换函数会让全文段落重渲染。随交互变化的状态(如已复核的段落集合)放进 ref 在 `onSelect` / 函数体里读,或接受一次全文重渲染(菜单懒挂载,每段只重算一枚按钮)。与 `content-visibility` 长文、命中标记兼容(右栏不在正文节点里)。

## 版式

- 多于一节时左侧是 `SectionNav` 目录(`SplitPane mode="document"`,宽 12rem;`nav={false}` 关掉)。阅读器随页面滚动(放在 `main` 或带 `data-scroll-root` 的定高滚动区里)。
- **单分节卡片标题带**:当只渲染单节且无左侧目录(`sections.length === 1` 且未强制 `nav={true}`)时,分节标题升格为 `BlockHeader`(`part="card"`,即 `CardHeader` 同一标题带规格:`data-part="card-header"` + `data-part="card-title"`),原文 / 译文 / 对照切换、命中导航与 `actions` 排在同一标题行右侧(`data-part="card-action"`),发丝分隔线在嵌于 `Card` 内时自动按卡片尺寸通栏出血,正文内不再重复渲染第二行 `h3`。窄宽下按 `BlockHeader` 规则拆成两行(首行标题、次行工具栏靠右),长文滚动时标题带照常吸顶。
- 多分节时顶部工具栏吸顶(让开 `SectionNav` 量到的吸顶页眉):显示方式切换 · 命中导航 · `actions`(宿主动作)。没有译文、没有关键词、没有动作时整条不渲染。
- 分节标题缺省 `h3`(`headingLevel` 改)。外框 `role="region"`,名称缺省「正文」(`aria-label` 覆盖)。

文案目录 `DOCUMENT_READER_LABEL_CATALOG`(zh-CN / en):正文、正文工具栏、显示方式、原文、译文、对照、目录、上一个、下一个、`{current}/{total}`、`{total} 处`、无匹配、暂无译文、`{number}.`、段落操作 `{section}` `{index}` `{side}` 等。

testId:根 `${testId}`;`-toolbar` `-mode`(选项带 `data-mode`)`-prev-hit` `-hit-counter` `-next-hit` `-actions` `-nav`(每项 `-nav-<key>`)`-section-<key>` `-p-<段落 id>-<侧>-actions`。data-part:`document-reader`、`reader-toolbar`、`reader-hit-nav`、`reader-sections`、`reader-section`、`reader-paragraph`(`data-paragraph-id`)、`reader-claim`(`data-claim-depth`)、`reader-claim-number`、`reader-hit`(`data-hit-index`,当前处 `data-active`)、`reader-untranslated`、`reader-parallel-heads`、`reader-body`、`reader-paragraph-text`(有右栏时的正文)、`reader-paragraph-aside`、`reader-note`(`data-label` `data-tone`)、`reader-paragraph-actions`。段落动作 testId `-p-<段落 id>-<original|translation>-actions`(菜单 `-menu`,项 `-item-<key>`)。

## 不做

批注(自由文字)、译文编辑、手机版式。段落级动作由宿主经 `paragraphActions` 给出,库不内置。PDF 原件的查找见 [PDF.md](./PDF.md)。
