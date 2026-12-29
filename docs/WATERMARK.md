# 站点水印

登录后的每一页可加两种水印,在「设置 → 外观」由管理员分别开关:

- **明水印**:页面上平铺当前用户信息(姓名,可加账号 / 工号末 4 位 / 日期时间 / 一行自定义文字),打印件同样带上。
- **隐水印**:近乎不可见的编码底纹,管理员可用还原工具从截图还原出用户与时间。拍屏不保证(拍屏泄露靠明水印);没有水印的截图不会被误判。

公开页(登录、已退出)不挂。Excel / CSV 导出不带水印。

**显示范围**:明水印是否显示由设置决定,`visibleEnabled && (visibleScope === "all" || 外网)`(`scopedWatermarkSettings(settings, publicZone)`,纯函数,入口 `./watermark`)。
`visibleScope` 为 `"all"`(全部)或 `"public"`(仅外网);账号行、工号末 4 位、日期时间、自定义行、深浅 / 字号 / 间距与隐水印一律照设置,不再有外网强制加行。
外网 = `SiteWatermark` 的 `publicZone` 属性,缺省取 `usePublicZone()`(`PublicZoneProvider zone="public"`,见 [enterprise.md](./enterprise.md) §6);不用该 Provider 的宿主自己传 `publicZone`;区域还没取到时传 `false` 即按内网渲染,是否先按外网处理由宿主决定。
外网读取期间 / 读取失败(`useSiteWatermark().settingsLoaded` 为 false)用 `PLATFORM_DEFAULT_WATERMARK_SETTINGS`(明水印开、仅外网、带工号末 4 位与日期时间,即后端缺省)兜底,外网不裸奔;内网仍按两项都关。
直接用 `EasyWatermark` 的宿主自己传 `scopedWatermarkSettings(settings, publicZone)`。要露出工号行时 `identity.employeeNumber` 要传。
`createPlatformWatermarkAdapter` 遇到没有 `visibleScope` 的响应(旧后端)按旧行为归一(`normalizeLegacyWatermarkSettings`:明水印关 / 缺省 → 开 + 仅外网 + 工号末 4 位 + 日期时间;明水印开 → 全部),外网明水印不因缺字段而丢。

后端需提供水印设置读写、会话载荷签发与还原接口(接口路径见下方「宿主接线清单」);本文只讲前端。

## 入口

| 入口 | 内容 | 依赖 |
|---|---|---|
| `@easy-enterprise/ui/watermark` | 类型 `WatermarkSettings` / `WatermarkIdentity` / `WatermarkSession` / `WatermarkBinding`、`WatermarkVisibleScope`、`DEFAULT_WATERMARK_SETTINGS` / `PLATFORM_DEFAULT_WATERMARK_SETTINGS`、范围收口 `scopedWatermarkSettings`、文字行 `watermarkLines`、载荷纯函数、隐水印编码参数(`DEFAULT_CODEC_STYLE` / `CODEC_STYLE_LIMITS` / `resolveCodecStyle` / `CODEC_GRID` / `CODEC_TILE_PX`,纯数据,不含编码器) | 纯数据(无 antd) |
| `@easy-enterprise/ui/watermark/react` | `EasyWatermark` 覆盖层组件、`SiteWatermark` / `useSiteWatermark` | antd(明水印);隐水印编码器按需分包 |
| `@easy-enterprise/ui/watermark/settings` | 设置卡片 `WatermarkSettingsCard`(外观页 `watermark` 插槽;右上角「还原」打开还原工具) | antd;还原工具按需分包 |

外壳(`AppShell` / `EnterpriseAppFrame`)与打印(`PrintDocument`)**不认识水印**,也不依赖 antd:宿主用 `EasyWatermark` 把它们包起来。

## EasyWatermark

```tsx
import { EasyWatermark } from "@easy-enterprise/ui/watermark/react";

<EasyWatermark settings={settings} identity={identity} session={session} onNeedSession={refetchSession} className="h-full">
  <EnterpriseAppFrame …>{children}</EnterpriseAppFrame>
</EasyWatermark>
```

- 包裹层是一个 `relative` 的 `div`(`className` 追加类,`testId` 给包裹层,明水印覆盖层为 `${testId}-visible`)。外壳根节点是 `h-dvh`,包裹层不影响它的高度;宿主若用 `[&>div]:h-full` 之类的规则约束外壳,把它改成约束包裹层,或给包裹层 `className="h-full"`。
- **明水印**:antd `Watermark` 适配。颜色取主题 `--ink` 令牌,透明度 / 字号 / 间距取设置 `visibleOpacity`(%,深色主题 ×0.8)/ `visibleFontSize`(px)/ `visibleGap`(px,横纵相同),缺省 10% / 16px / 120px,范围见 `WATERMARK_VISIBLE_LIMITS`(越界值就近夹回,并对齐步长:深浅 / 字号取整、间距取 8 的档位);旋转 -22°、字体 `--font-sans`;切深浅色 / 换主题 / 改设置自动重画;打印纸面恒为白底,所以打印时一律用浅色一档、按设置原透明度(应用外壳里 Ctrl+P:beforeprint 时转浅色重画、afterprint 恢复;放在打印纸面 `.eui-print-doc` 里自动为浅色,也可显式 `scheme="light"`)。antd 自带防删防改。覆盖层 `easy-watermark-visible`(组件自动引入 `src/watermark/watermark.css`,宿主无需额外 import)不吃指针,并设 `print-color-adjust: exact`,打印时照印。只盖住包裹层内的内容;antd Modal / Drawer 之外的弹出层(Popover、下拉)不带明水印。
- **隐水印**:`settings.invisibleEnabled` 且 `session.payloadDigits` 非空时才挂;按需加载编码器,挂一层固定铺满视口的节点(`easy-watermark-invisible`,盖住所有弹层、不吃指针),经 CSS `mix-blend-mode` 与页面及弹层混合。浏览器不支持 `mix-blend-mode` 时不挂;宿主不要给 `<body>` 或外壳根节点设 `isolation: isolate` / 会形成独立混合组的样式,否则覆盖层无法与页面内容混合。深浅色、载荷或设备像素比变化时自动重建。检测到篡改后自动恢复并回调 `onTamper(reason)`(可上报审计;同一原因只报一次,直到层恢复完好)。挂不上(分包取不到、浏览器缺 canvas / 混合模式、载荷不合法或重画失败)时不回调 `onTamper`,改回调 `onLayerError({ code: "load" | "unsupported" | "render" })`。打印不印(`src/watermark/watermark.css` `@media print`)。`invisible={false}` 关掉(打印纸面用)。
- **时间**:日期时间行按 `session.serverTime` 校正后的服务端时间、业务时区(`APP_TIME_ZONE`)显示到分钟;每到服务端时间的整分(+1 秒余量)刷新一次并调用 `onNeedSession` —— 载荷按「当前分钟」由服务端计算,宿主在这里重取 `GET /auth/watermark` 并传入新 `session`,隐水印随之重建。水印由关转开、或隐水印打开时 `session.payloadDigits` 为空(如明水印开着时管理员再打开隐水印,手里的会话是隐水印关着时取的),也立即调一次 `onNeedSession`;每个边沿只调一次,服务端仍给 `null` 时等下一个整分。
- 生产不传 `codecStyle`。
- 服务端给的载荷格式不合法时不挂隐水印,也不回调 `onTamper`。
- 两项都关时只渲染包裹层和子节点,不加载任何水印代码。静态覆盖层,无动画。
- **防篡改监测**:明 / 隐两层均监测覆盖层的 DOM 与样式异常,发现异常即自动恢复并回调 `onTamper(reason)`(`removed` / `hidden`),同一原因在恢复完好前只报一次;组件卸载后自动停止监测。
- **挂不上**:隐水印层挂不上(`load` 分包取不到、`unsupported` 浏览器缺 canvas / `mix-blend-mode`、`render` 绘制失败含换 DPR 重绘)经 `onLayerError({ code, cause? })`(类型 `WatermarkLayerError`)报出,与篡改的 `onTamper` 分开;`EasyWatermark` / `SiteWatermark` 都透传。层缺失期间不重试,下次输入变化(载荷每分钟换一次、深浅色、编码参数)时重新挂;**同一 `code` 只报一次,直到某次挂载成功**——`load` / `unsupported` 这类持久失败不会随每分钟重建反复上报,换了 `code` 或成功挂上后再失败才再报。
- **让位区**:内容里需要「只显示自己水印」的区域(设置卡片的预览框)向最近的 `EasyWatermark` 登记(内部钩子 `useWatermarkExclusion`),明水印覆盖层在该区域按 `clip-path` 挖洞。不靠 z-index,不改覆盖层的层叠关系;洞是节点矩形与所有裁剪祖先(`overflow` 非 `visible`)及覆盖层矩形的交集:节点半滚出滚动区时只挖可见的那一半,不会挖到滚动区外(顶栏)的站点水印,完全滚出则不挖。不轮询:节点 / 包裹层尺寸变化走 `useElementSize`(ResizeObserver),滚动(捕获阶段,任意滚动区)与窗口缩放走事件,洞没变不重写;没有登记时不挂任何监听。打印时(`beforeprint`)去掉洞、`afterprint` 恢复,纸面上站点水印完整。让位区之间**不支持互相重叠**(洞按 `evenodd` 叠加,重叠处会被填回)。祖先没有 `EasyWatermark`(陈列站、演示模式)时登记什么也不做。**隐水印肉眼不可见,不让位**:它仍盖在让位区上。
- 水印仅用于溯源标识,不替代服务端访问控制。

## 打印

`PrintDocument` 是 `window.open` 打开的独立页面,不在外壳里。把纸面内容包起来,只挂明水印:

```tsx
<PrintDocument title={title} ready={ready} testId="print">
  <EasyWatermark settings={settings} identity={identity} session={session} invisible={false}>
    {content}
  </EasyWatermark>
</PrintDocument>
```

明水印画好之前覆盖层带 `aria-busy="true"`,自动打印与「打印」按钮会等它落定(与受保护图片同一判定,10 秒兜底)。

## 设置卡片

入口 `@easy-enterprise/ui/watermark/settings`(依赖 antd;还原工具按需分包,不在首包)。放进外观页的 `watermark` 插槽:

```tsx
import { WatermarkSettingsCard } from "@easy-enterprise/ui/watermark/settings";

<EnterpriseAppearanceSettingsSurface
  labels={catalog.appearanceSettings}
  canManageGlobal={canManageGlobal}
  generalSettingsAdapter={generalAdapter}
  watermark={<WatermarkSettingsCard adapter={watermarkAdapter} previewIdentity={identity} />}
/>
```

- 插槽只在 `canManageGlobal`(`settings.app_setting.update`)时渲染,位于全站外观之后;外观页本身不引用卡片(`./enterprise` 保持无 antd)。`adapter` 用外壳同一个 `WatermarkAdapter` 实例(`createPlatformWatermarkAdapter`),保存后外壳水印经 `subscribe` 立即更新。卡片只在挂载 / 重试时 `loadSettings`,父级重渲染给新对象不会冲掉草稿。
- 布局:标题行「水印」+ 一句说明,右侧「还原」(`adapter.resolve` 存在才出现);左栏明水印 / 隐水印开关、明水印开着时的「显示范围」(全部 / 仅外网,分段切换;预览不受它影响)、内容勾选(账号 / 工号末 4 位 / 日期时间,姓名始终包含)、一行自定义文字;右栏预览。
- **样式**(明水印开着才出现):「深浅」4–30 %、「字号」12–32 px 两条滑块带数字框;「密度」只有滑块,两端刻度「稀」「密」,向右更密(内部换算成 `visibleGap`,间距越小越密),拖动时的提示与读屏文字报实际间距(「间距 120px」)。数字框输入的小数取整后才进草稿,PUT 只带整数。范围取 `WATERMARK_VISIBLE_LIMITS`。「恢复默认样式」把三项改回缺省(只改草稿,仍需保存)。
- **预览**:生产 `EasyWatermark` 只开明水印(`invisible={false}`、不取会话)包住一块示意页面,深浅 / 字号 / 间距 / 深浅色走与真实覆盖层同一个样式解析。预览框向外层的站点水印登记为让位区:卡片放在 `SiteWatermark` 里时,站点明水印在框内让位,框内只有草稿的水印、框外照常铺满(「明水印未开启」状态同样让位);外壳里没有站点水印则无事发生。站点隐水印肉眼不可见,不让位,仍盖在预览上。所见即所得因此成立。
- 编辑只改草稿,「保存」整份 PUT(含 `visibleScope` / `visibleOpacity` / `visibleFontSize` / `visibleGap`;`customText` 去首尾空白,≤80 字)。保存失败原地提示;服务端 422 `WATERMARK_ENVELOPE_KEY_REQUIRED`(未配置加密密钥时开启隐水印)给出专门提示,其它 422 提示检查内容,宿主的请求错误只要带上 `detail.code`(`readErrorInfo` 能读到)即可。加载失败可重试。
- 文案 `WATERMARK_SETTINGS_LABEL_CATALOG`(zh / en),经卡片的 `labels` / `locale` 覆盖(不在 `createEnterpriseLabelCatalog` 里)。
- `testId` 缺省 `watermark-settings` → `-visible` / `-invisible` / `-visible-scope` / `-style`(`-reset-style`)/ `-include-account` / `-include-employee-tail` / `-include-datetime` / `-custom-text` / `-preview`(`-preview-mark`)/ `-save` / `-save-error` / `-loading` / `-load-failed` / `-retry` / `-restore` / `-restore-dialog`(`-loading` / `-decoder`)。

## 还原工具

入口 `@easy-enterprise/ui/watermark/decoder`(懒加载,不依赖 antd)。宿主不单独做页面:设置卡片右上角「还原」打开「水印还原」对话框(`Dialog` xl),对话框正文就是按需加载的 `WatermarkDecoder`(`resolve` = `adapter.resolve`);关闭即卸载,再打开是全新一份,Esc 关闭。也可以在别处直接用组件:

```tsx
const WatermarkDecoder = dynamic(() => import("@easy-enterprise/ui/watermark/decoder").then((m) => m.WatermarkDecoder), { ssr: false });

<WatermarkDecoder resolve={(digits) => watermarkAdapter.resolve!(digits)} testId="watermark-decoder" />
```

- **流程**:上传或拖入截图(PNG / JPEG / WebP,缺省 ≤ 20 MiB,`maxBytes` 可改)→ 先读文件头尺寸(PNG / JPEG / WebP / GIF,JPEG 按 EXIF 方向换算),超过 4000 万像素直接提示「图片过大」、不解码 → 只解一次,直接解成长边 ≤ 4096 的位图(四角矫正用),再画出长边 ≤ `MAX_DECODE_EDGE` 的一份去解码 → 在 Web Worker 里解隐水印,30 秒硬超时(到点终止 Worker,提示「还原超时」);环境没有 Worker 时同线程解,输入始终是已降到 `MAX_DECODE_EDGE` 的那份,耗时有界;换图即中止上一轮 → 把解出的 24 位数字串交给宿主 `resolve` → 显示结果。解码期间根节点 `aria-busy`,上传区下方显示「正在还原」。
- **验签在服务端**:浏览器不持有站点密钥,只拆数字串(`splitPayloadDigits` / `unpackPayload`)。`resolve` 返回 `{ valid, version, siteId, siteMatch, wmId, minute, time, user }`(`WatermarkResolution`,即 EasyFrame resolve 接口的响应);`valid` 为 false 时结果区顶部出警示提示「校验未通过」(编码可能伪造,或密钥已更换),通过时不额外标注。
- **结果**:用户(姓名 / 账号 / 工号 / 邮箱 / 状态)、时间(按 `AppClockProvider` 的业务时区,`timeZone` 可覆盖)、站点。截图来自其他站点(`siteMatch: false`,此时 `user` 为 null)只提示「该截图来自其他站点（站点 N）」,不再显示账号区、校验警示与「未找到对应账号」;未知 wmId(`siteMatch` 为 true、`user: null`)提示「未找到对应账号」,仍显示时间与站点;没解出时只给一句失败原因(「图像过小」「未检测到水印」「水印受损,无法还原」),不显示任何诊断数字;查账号失败可重试;`resolve` 以带 4xx `status`(`error.status` 或 `error.response.status`,408 / 429 除外)的错误拒绝时只提示请求被拒、不给重试。
- **解码**(`decodeWatermarkImage`,纯 TS,Worker 与 Node 通用):仅接受校验通过的载荷,不做猜测性还原。
- **视图**(页签,解完才可点后两项):「原图」(四角矫正后改显示矫正后的图)、「增强」、「折叠砖」。诊断数字不在界面显示,只在陈列站实验室的「诊断」里看。
- **四角矫正**:手机拍屏时点「四角矫正」,在全屏层里依次点屏幕的左上、右上、右下、左下角(可撤销,Esc 取消),矫正成矩形后重新解码,原图页签改显示矫正后的图。浅色主题正对屏幕的照片通常无需矫正即可还原。
- `labels` / `locale`(`WATERMARK_DECODER_LABEL_CATALOG`);`testId` → `-drop` / `-input` / `-busy` / `-error` / `-views`(`-tabs`、`-tab-*`、各视图)/ `-corners` / `-corner-picker`(`-hint` / `-image` / `-point-<n>` / `-undo` / `-cancel`)/ `-result`(`-resolving` / `-summary` / `-user-name` / `-invalid` / `-summary-item-<key>` / `-not-found` / `-unknown-user` / `-resolve-error`)。
- 入口只导出解码核与界面;编解码与还原工具按需分包,不打进 `./watermark`、`./watermark/react`、`./watermark/settings` 的首屏主包。
- 只有 `settings.app_setting.update` 的管理员能调 resolve;入口就是设置卡片上的「还原」,与卡片同一权限,宿主不再设「水印还原」页面与导航项。
- **打包**:Worker 用 `new Worker(new URL("./decode-worker-entry.ts", import.meta.url), { type: "module" })` 字面写法,Vite 与 Next(webpack / Turbopack)都会单独打包,宿主无需配置;Next 宿主用 `next/dynamic` + `ssr: false` 引入组件。
- **实验室**:陈列站 `#/watermark-lab` 挂生产水印层,只经 `codecStyle` 调参;回归见 `src/watermark/codec/` 测试与 `gallery/tests/watermark-lab.spec.ts`。

## 宿主接线清单

宿主接线由三件套完成,不再各写一份取数 hook 与订阅表:数据口 `createPlatformWatermarkAdapter`(`@easy-enterprise/ui/watermark`,纯函数)、外壳状态 `useSiteWatermark` 与组件 `SiteWatermark`(`@easy-enterprise/ui/watermark/react`)。

1. 后端:接入 EasyFrame 的水印后端接口(设置读写、会话载荷签发与还原),并配置加密密钥(隐水印必需)。
2. 数据口:模块顶层建**一个**实例,外壳、外观设置页与还原工具共用(保存推送的订阅表挂在实例上):

   ```ts
   import { createPlatformWatermarkAdapter } from "@easy-enterprise/ui/watermark";

   export const watermarkAdapter = createPlatformWatermarkAdapter(platformRequest); // basePath 缺省 "/api/v1"
   ```

   - 接口:`GET` / `PUT ${basePath}/app-settings/watermark`、`GET ${basePath}/auth/watermark`、`POST ${basePath}/app-settings/watermark/resolve` `{ digits }`;PUT 体不含 `siteId`(站点号只在部署时定,GET 仍返回;`createPlatformWatermarkAdapter.saveSettings` 一处剥掉,自建数据口同样不要提交它);`saveSettings` 成功后把服务端回写的值推给 `subscribe` 的订阅者;错误原样抛出(设置卡片经 `readErrorInfo` 读 `detail.code`)。
   - `PlatformRequestFn` = `<T>(path, init?: { method?: string; body?: string }) => Promise<T>`:`path` 已含前缀,`body` 是序列化好的 JSON 字符串,GET 不带 `init`。签名为 `platformRequest<T>(path, init?: RequestInit, …)` 的宿主原样传入;请求函数收对象体的宿主包一行:`(path, init) => request(path, { method: init?.method, json: init?.body === undefined ? undefined : JSON.parse(init.body) })`。
   - 演示模式或别的后端:自己实现 `WatermarkAdapter`(`loadSession` 给 `null` 即不挂隐水印;不给 `resolve` 则设置卡片不显示「还原」)。`saveSettings` 成功后**必须**把存下的值推给 `subscribe` 的每个订阅者(同 `createPlatformWatermarkAdapter`;陈列站的内存数据口 `gallery/src/pages/watermark-fixtures.ts` 可照抄),否则管理员保存后外壳水印不会即时更新。
3. 外壳:用 `SiteWatermark` 包住 `EnterpriseAppFrame`(强制改密页同样包上),`identity` 取 `/auth/me` 的 `name` / `username` / `employeeNumber`:

   ```tsx
   <SiteWatermark adapter={watermarkAdapter} accountKey={identity?.accountId ?? null} identity={watermarkIdentity} className="h-full">
     <EnterpriseAppFrame …>{children}</EnterpriseAppFrame>
   </SiteWatermark>
   ```

   - `accountKey` 为 `null`(身份未落定)不取数;非空后设置与会话各取一次,互不牵连:设置读不到按两项都关(`settingsLoaded` 为 false;外网另有平台缺省兜底),会话读不到沿用手里那份(首次为 `null`)。换账号(含回到先前的账号、登出再登入)或换数据口都立即回到两项都关、`settled` 重新等并重取,上一轮迟到的响应丢弃。保存推送即时换上新设置,不重取会话;`onNeedSession`(整分 / 隐水印要载荷)重取会话,失败保留旧的,并发时只认最后一次。读取期间按两项都关渲染,子树不等水印。
   - 零授权引导页与应用停用页经 `EnterpriseShellGate` 的 `wrapIdentityPage={(identity, page) => <SiteWatermark …>{page}</SiteWatermark>}` 包上,不要为此重写 `renderOnboarding` / `renderAppDisabled`。不可达、加载中与公开页不包。
   - 透传 `invisible` / `onTamper`(明水印、隐水印两层共用,`reason` 为 `removed` / `hidden`)/ `onLayerError`(隐水印挂不上,可上报)/ `testId`(同 `EasyWatermark`)。
4. 打印路由:纸面内容要等水印落定再开印时,用 `useSiteWatermark({ adapter, accountKey })` 取 `{ settings, settingsLoaded, session, settled, onNeedSession }`;外网时自己用 `scopedWatermarkSettings` 收口(读取期间用 `PLATFORM_DEFAULT_WATERMARK_SETTINGS` 兜底),把 `settled` 计入 `PrintDocument` 的 `ready`,纸面内容外包 `EasyWatermark invisible={false}`;不需要等的可直接 `SiteWatermark invisible={false}`。
5. 外观设置页:`watermark` 槽传 `<WatermarkSettingsCard adapter={watermarkAdapter} previewIdentity={watermarkIdentity} />`(`@easy-enterprise/ui/watermark/settings`),还原工具随卡片「还原」按钮打开,不再单独建路由。
