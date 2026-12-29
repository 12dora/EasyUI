# 权限守卫(`@easy-enterprise/ui/permission`)

按权限渲染按钮与链接的体验层。前端判断只是提示,真正的鉴权在服务端。零授权账号的整页引导见 [enterprise.md](./enterprise.md)「无业务权限引导」。

## 规则

宿主只提供两类输入,守卫据此得出展示状态:

| 输入 | 来源 | 说明 |
| --- | --- | --- |
| `permission` | 客户端权限码,经 `PermissionProvider` 的 `has` 判断 | `PermissionRule`:单个码、`{ anyOf: [...] }` 或 `{ allOf: [...] }`;空 `anyOf` 为假,空 `allOf` 为真 |
| `action` | 服务端 `allowed_actions` 的一项 `{ allowed, reason? }` | 给出时以它为准,忽略 `permission`;`null` = 数据已加载但缺这个 key → 一律隐藏 |

无权限时的展示(`denied` 可覆盖):

| 情形 | 缺省展示 |
| --- | --- |
| 有权限 / 服务端 `allowed: true` | 原样渲染 |
| 无权限且有原因 | `disabled`:置灰并说明原因 |
| 无权限且没有原因 | `hidden`:不渲染(说不清原因的灰按钮只会让人困惑) |
| `denied="text"` | 纯文本,`title` 带原因 |
| `action === null` | `hidden`,不受 `denied` 覆盖 |

原因的来源:服务端 `reason` → `PermissionProvider` 的 `labels.actionDenied`(缺省「当前不可用」/ "Unavailable")。客户端权限码判否时用 `PermissionProvider` 的 `deniedReason`,不参与服务端拒绝的兜底;没给就隐藏。

`allowedActionOf(source, key)` 从 `allowed_actions`(`[{ key, allowed, reason }]` 列表或按 key 的对象)取一项:`undefined` = 数据还没加载,`null` = 已加载但缺该 key。不要用 `list.find()`,它的 `undefined` 会被当成没有服务端裁决而显示为可用。

## 导出

| 导出 | 说明 |
| --- | --- |
| `PermissionProvider({ has, deniedReason?, labels?, locale?, children })` | 挂在应用根;`has(code)` 判断当前用户是否有该权限码。`locale` 缺省跟随 `UiLocaleProvider` |
| `useHasPermission(rule): boolean` | 规则是否满足。**没有 Provider 时恒为 `true`**:宿主未接入权限时不应把整套界面藏掉 |
| `useGuard(request): GuardDecision` / `useGuardDecider()` | `{ state: "enabled" \| "disabled" \| "text" \| "hidden", reason }`;一次渲染里要判定多项(菜单项、按钮组)时用 `useGuardDecider()` 取判定函数,不在循环里调 Hook |
| `GuardedButton` | `Button` 的全部属性 + `permission?` / `action?` / `denied?` |
| `GuardedLink` | 链接,属性见下 |
| `decideGuard` / `evaluateRule` / `allowedActionOf` | 纯函数,无 React,服务端也可 import |
| `PERMISSION_LABEL_CATALOG` / `PermissionLabels` | 缺省文案 |
| 类型 | `PermissionRule` / `AllowedAction` / `AllowedActionEntry` / `AllowedActionsSource` / `DeniedDisplay` / `GuardState` / `GuardDecision` / `GuardInput` / `GuardRequest` / `PermissionProviderProps` / `GuardedButtonProps` / `GuardedLinkProps` |

## 渲染行为

### `GuardedButton`

- 有权限:原样 `Button`。
- 置灰且有原因:`Button` 的 `blockedReason`(可聚焦、可点、`aria-disabled`,点击以 toast 说明原因);置灰但没有原因:原生 `disabled`。
- `text`:`<span data-part="guarded-text">`,保留 `id` / `aria-*` / `data-*` 与 `testId`。
- `ref` 透传到 `<button>`,可直接替换 `Button`(popover 锚点、对话框关闭后还焦点)。

### `GuardedLink`

属性:`href`(已本地化,库不拼 locale 前缀)、`children`、`className?`、`testId?`、`permission?`、`action?`、`denied?`、链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`,有权限时原样转交)、`renderLink?`(单个链接的渲染覆盖,优先于 `EasyRouterProvider`)、`deniedToastVariant?: "warning" | "error"`(缺省 `warning`)。

- 有权限:`renderLink`,或 `RouterLink`(Provider 的 `Link`,没挂时原生 `<a>`)。
- 置灰:`<span role="link" aria-disabled="true">`,仍可点击与按 Enter,用 toast 说明原因;没有原因可解释时 `tabIndex={-1}`,不进 Tab 序列。
- `text` / `hidden` 同按钮。

## 用法

```tsx
<PermissionProvider has={(code) => identity.permissions.has(code)} deniedReason="无此操作权限">
  <GuardedButton permission="order.edit" onClick={edit}>编辑</GuardedButton>
  <GuardedButton action={allowedActionOf(row.allowedActions, "approve")} onClick={approve}>审批</GuardedButton>
  <GuardedLink href={href("/orders/new")} permission={{ anyOf: ["order.create", "order.import"] }}>新建</GuardedLink>
</PermissionProvider>
```

单元测试用 `@easy-enterprise/ui/testing` 的 `PermissionTestProvider`,见 [testing.md](./testing.md)。
