# 紧凑移动外壳(`@easy-enterprise/ui/compact`)

手机 H5 / 内嵌 WebView 用的外框:没有侧栏、顶栏、页脚,只有一个居中窄工作区 + 可选底部导航。
独立子路径,不进根入口;不牵连 `next`、antd、dayjs、tiptap。

```ts
import { CompactAppFrame, BottomTabBar } from "@easy-enterprise/ui/compact";
```

## 拼装

身份门与 antd 不在外框里,宿主在外面套(与 AppShell 宿主同一套):

```tsx
<EnterpriseShellGate session={session} /* … */>
  {(identity) => (
    <HostPreferences identity={identity}>
      <NavIntentProvider onIntent={nav.onIntent} onPrefetch={(href) => router.prefetch(href)}>
        <CompactAppFrame
          testId="mobile-frame"
          tabBar={
            <BottomTabBar
              items={items}            // 宿主按路径 / 权限筛好
              activeKey={activeKey}    // 二级页没有匹配项时传 null
              testId="mobile-tabs"
            />
          }
        >
          {children}
        </CompactAppFrame>
      </NavIntentProvider>
    </HostPreferences>
  )}
</EnterpriseShellGate>
```

登录落地页、免登中转页不传 `tabBar`,也不套身份门:`<CompactAppFrame testId="…">{children}</CompactAppFrame>`(滚动区为 `${testId}-main`)。
用到 antd 组件的页面在外框外再包 `EasyAntdProvider`(可按语言拆包);本入口不 import antd。

## CompactAppFrame

| 属性 | 说明 |
|---|---|
| `tabBar` | 底栏(通常是 `BottomTabBar`),排在 `<main>` 之后的文档流里 |
| `motionLevel` | 动效档位。与 AppShell 相同:渲染 `<MotionPolicy wrapper={false}>`,省略时沿用外层宿主的 Policy(外层 `"none"` 照样生效),没有外层为 `"default"`;低端 WebView 想减动效时显式传 `"subtle"`。档位写在根节点 `data-easy-motion` |
| `maxWidth` | 内容列最大宽度:`"lg"` / `"xl"`(缺省,36rem)/ `"2xl"` / `"full"`;框内 `BottomTabBar` 不传 `maxWidth` 时跟随 |
| `mainRef` | 拿到全宽滚动的 `<main>`(例如路由切换时滚回顶部) |
| `mainClassName` | 追加到内容列(居中限宽、`easy-workspace`,children 的直接父节点) |
| `testId` / `className` / `style` | 根节点 |

滚动机制与 AppShell 相同:外框恰好一屏高(`h-dvh overflow-hidden`),`<main>` 自己滚动,底栏 `shrink-0`
排在流里 —— **不是** `fixed`。所以:

- 内容不会被底栏遮住,main 不需要为底栏加大 `pb`;
- main 内的 `FormFooter`(吸底操作条,含 `FormLayout footer` 插槽渲染的那条)自然贴在底栏上方,**不用** `offsetBottom`;
- iOS 地址栏收放 / 钉钉 WKWebView 走 `dvh` + main 滚动,与 AppShell 已验证的路径一致。

`<main>` 是**全宽**滚动区(平板 / 宽 WebView 上滚动条贴右边、两侧空白处也能滚);里面一条居中限宽的
内容列才是工作区(`easy-workspace`),并登记为 JS 钩子的工作区所有者:`ws-*` 变体与 `useWorkspaceWidth`
都按这条窄列算(见 [WORKSPACE.md](./WORKSPACE.md))。

与 AppShell 同名的留白变量(四边 16px):`--app-shell-main-pt` / `--app-shell-main-pb` 在 main 上(吸底条按滚动区抵消),
`--app-shell-main-px` 在内容列上;`FormFooter`、`PageHeader bleed` 等读变量的部件不必区分外壳。

**安全区只算一次。** 底栏用 `.easy-safe-bottom` 让开 Home 指示条;有 `tabBar` 时外框在 main 上把
`--easy-safe-bottom-inset` 设为 `0px`,main 里同样走 `.easy-safe-bottom` 的吸底条(`FormFooter`)只留自己的最小内边距,
不再叠一份约 34px 的空白。没有底栏时 main 不动这个令牌,吸底条照常让开安全区。

**嵌套。** 外框已在另一个外壳 / 外框之内(AppShell 的 main、`WorkspaceFrame`、陈列站的预览舞台
`WorkspaceOwnerScope`)时,滚动区渲染为 `<div>`(页面不出现第二个 `<main>` 地标),内容列也不登记工作区 ——
最外层所有者说了算,与挂载顺序无关。

### 底部 chrome 变量

`COMPACT_CHROME_BOTTOM_VAR` = `--easy-chrome-bottom`,写在外框根节点上:有 `tabBar` 时 = 底栏块高
(56px + 1px 顶线 + `env(safe-area-inset-bottom)`),没有时 `0px`。它只给**流外**叠加物用:
框内 `fixed` 的悬浮按钮,或宿主自己仍占视口底的条。main 内第二条吸底条要躲开这类东西时写
`<FormFooter offsetBottom="var(--easy-chrome-bottom)">`。常规页面用不到。`offsetBottom` 在 FormFooter 自身节点上解析,外框根上的变量可直接写;
吸底时它连同自身高度换算成像素,写进最近滚动容器(这里是 main)的 `scroll-padding-bottom`,校验滚到字段不被挡住。

`tabBar` 换成自定义节点时该变量仍按 `BottomTabBar` 的高度算;高度不同的自定义底栏不要读它。

## BottomTabBar

| 属性 | 说明 |
|---|---|
| `items` | `BottomTabItem[]`:`key` / `href` / `label`,可选 `icon`(20px,在文字上方)、`badge` + `badgeLabel` + `badgeMax`(数字角标上限,缺省 99 → 「99+」)、`disabled`、`testId`,以及链接行为字段 `prefetch` / `scroll` / `replace` / `target` / `rel` |
| `activeKey` | 当前项;没有匹配项传 `null` |
| `maxWidth` | 格子所在列的最大宽度;缺省跟随外层 `CompactAppFrame` |
| `renderLink` | 链接渲染覆盖(`LinkRenderArgs`);缺省 `NavIntentLink`(`RouterLink` + 意图通道;EasyRouterProvider 的 Link,没挂时原生 `<a>`)。须把参数里的 `onClick` 接到链接上(底栏在里面记导航意图):放行的点击最先调;要拦的点击先 `preventDefault()` 再调。预取归链接:用 `NextNavLink`(`onNavigate={args.onClick}`)/ `NavIntentLink`,或自己展开 `navIntentTarget(useNavIntentChannel(), href).prefetchHandlers` |
| `labels` / `locale` | 文案(`BOTTOM_TAB_BAR_LABEL_CATALOG`:`navLabel` 底部导航 / Bottom navigation) |
| `testId` | `<nav>`;每项缺省 `${testId}-${key}` |

- 等宽格(`flex-1`),每格高 56px,粗指针下 `easy-hit` 再兜底 ≥ 44px;格子所在列与内容列同宽居中(`maxWidth`,缺省跟随外框,框外 `"xl"`)。
- 当前项 `aria-current="page"`、主色链接档字(`text-nav-active`,半粗)+ 顶边同色指示条(`bg-nav-active`),与侧栏选中同一套;其余 `text-ink-soft`。
- 纯文字项 `text-body-plus`(14/22);带图标时文字退到 `text-caption`。不要用任意字号。
- `prefetch` 缺省 `false`:底栏常驻,逐项预取会在首屏把整站拉一遍;需要时外层 `NavIntentProvider onPrefetch`,或单项写 `prefetch: true`。
- 意图 / 预取(`NavIntentProvider`,`@easy-enterprise/ui/shell`):指针移入 / 聚焦某格的链接调 `onPrefetch(href)`(一次点按 / 一次悬停 + 点击只调一次;须幂等);
  只有普通左键、同窗口打开的点击调 `onIntent(href)`(⌘ / Ctrl / 中键 / `target="_blank"` 不调,见 `isPlainNavClick`)。
- 角标走导航角标同一套(侧栏 `NavLink.badge`):只放待办 / 未读**计数**,`0` / 负数与空串不显示,超过 `badgeMax`(缺省 99)显示「99+」,药丸 `aria-hidden`,
  读屏读 `badgeLabel`。状态、类别等属性写进文字,不做角标。
- `disabled` 项渲染为不可点的文字(`aria-disabled`),不是链接,也不触发意图 / 预取。
- 表面:`border-t border-hairline bg-paper/95 backdrop-blur` + `.easy-safe-bottom`(安全区令牌,不手写 `env()`);`relative shrink-0`,禁止 `fixed` / `absolute`。

需要 `<meta name="viewport" content="… viewport-fit=cover">`,安全区变量才有值(见 DESIGN-SPEC 手机节)。

## 模拟视口(预览「手机宽度」)

宿主在桌面浏览器里做「手机宽度」预览(如 390px 的模拟身份)时,只给页面内容限宽不够:Dialog / SlideOver 是 portal,挂在 `document.body` 上,
视口媒体查询读的又是真实窗口 —— 预览里 Dialog 仍是桌面卡片、SlideOver 宽度按整个窗口算、表格不换卡片。用 `SimulatedViewportProvider`(`@easy-enterprise/ui/primitives`)声明模拟宽度:

```tsx
<SimulatedViewportProvider width={390}>
  <CompactLayoutProvider compact>{/* 限宽的页面内容 */}</CompactLayoutProvider>
  {/* Dialog / SlideOver 只要在这棵 React 子树里,即使 portal 到 body 也读得到(React context 沿 React 树传) */}
</SimulatedViewportProvider>
```

Provider 内:`useIsPhone()` 按模拟宽度判定(< 48rem);`useOverlayCompact()` 模拟手机时恒为紧凑;`Dialog` 为整宽 sheet,宽度夹到模拟宽度;`SlideOver` 宽度夹到模拟宽度、贴居中的模拟列;两者留白 16px。`useSimulatedViewportWidth()` / `useSimulatedPhone()` 读当前模拟状态。

没有 Provider(或 `width={null}`)时一切照真实视口,行为不变;嵌套时内层覆盖外层,`width={null}` 取消外层模拟。
遮罩仍铺满真实窗口;模拟宽度 ≥ 48rem(平板)时 Dialog 仍是桌面卡片,只有 SlideOver 的宽度被夹到该宽度。这是版式预览,不模拟触控、安全区与软键盘。

## 不在本入口

- 钉钉 JSAPI 免登:`@easy-enterprise/ui/dingtalk`。
- 文字返回链接的紧凑页头:`PageHeader density="compact"`;等宽页签:`TabList layout="fill"`;
  吸底条抬离下方 chrome:`FormFooter offsetBottom`。都在原入口。
- 应用 ID、路由表、权限键、导航项筛选:留在宿主。
