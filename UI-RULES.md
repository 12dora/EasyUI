# EasyUI 界面编写规则(给 AI agent / 开发者)

用 `@easy-enterprise/ui` 搭宿主页面时必须遵守。每条规则标明由哪条 lint 规则(`easy-ui/*`,随 `eslint.smells.config.mjs` 接入,`pnpm lint` / `easyui-check-smells` 会失败)或 doctor 检测(`easyui-doctor --suggest`)把关;标「评审」的暂无自动检查,靠自觉与代码评审。

本文随包发布:`pnpm exec easyui-doctor --rules` 打印它的绝对路径。宿主在 CLAUDE.md / AGENTS.md 里引用的写法见 `docs/DISTRIBUTION.md`。

总原则:**用库的 API 表达意图,不要手写样式去逼近效果。** 间距、颜色、选中态、状态色都由库按主题与密度统一给出;手写一次,换主题或暗色就会错位。

## 1. 说明文字放进 Field 的 `help`,不要写在输入框下面

控件下方的文字分三种:`hint` = 短格式 / 单位 / 计数(≤ 12 个汉字,单行,有错误时让位);`description` = 一句填写说明(≤ 40 个汉字,可折两行,始终可见,错误行在前);`help` = 更长的背景解释(标签后的「?」,悬停 / 聚焦 / 点按显示,不占行高)。说明文字用 `description` 或 `help`,不要自己在控件下面写 `<p>`。

多列栅格(`FormGrid` / `FormLayout` / `FormSection`)里的字段只用 `help`(标签后的 ?)+ 短 `hint`;`description` 只用于单列表单和设置行。原因:同一行的字段会被带说明句的那一格撑得高低不齐。单位不写进标签(「间隔（毫秒）」「占比（%）」),数字的单位用 `FieldInputNumber unit="毫秒"`(输入框后缀),标签只留名称;巡检规则 `field-label-unit` 把括号单位的标签判为失败。

```tsx
// ✅
<Field label="信用额度" help="按客户等级自动带出，修改后需财务复核。" hint="单位：万元">
  <Input />
</Field>
<Field label="发票金额" description="按整张发票填写；填 0 清除"><Input /></Field>

// ✅ 单位是后缀,标签只有名称
<FormField name="gap" label="单次请求最短间隔" help="两次请求之间至少等待的时间。"><FieldInputNumber min={0} unit="毫秒" /></FormField>

// ❌ 在控件下面再写一段说明:多占一行,同一行的字段高度不齐
<Field label="信用额度"><Input /></Field>
<p className="text-xs text-ink-soft">按客户等级自动带出，修改后需财务复核。</p>
```

### 字段标签

- 字段标签 13px(`text-label`,medium,`ink-soft`),单行显示,放不下截断并带 `title`;必填星号在标签**之前**,颜色 `--signal-ink`(AA),与文字间隔 4px,对读屏隐藏(必填由控件的 `aria-required` 表达;勾选组、分段切换这类 ARIA 不允许 `aria-required` 的组控件,Field 自动在标签末尾补一段视觉隐藏的「必填」/ "required",组名经 `aria-labelledby` 读到它 —— 宿主不要自己往标签里写「（必填）」)。省略号由标签的截断层画,与文字同号同色。
- 标签→控件间距来自 `--ui-field-gap`(缺省 4px,紧凑 / 适中 4px、宽松 8px,随「行距」偏好);hint / 错误紧贴控件下 4px。
- 栅格里每个字段都留一行 24px 标签带(无标签的字段也留空位),错误槽预留一行高(18px,向行距借位):同一行字段的控件槽顶边、底边始终相同,某个字段报错也不会把整行撑高。栅格外的字段没有标签就不占位。
- 控件槽:`data-part="field-control"`,最小高 = 控件尺寸(sm 24 / md 32 / lg 40),内容垂直居中、横向铺满。矮控件(开关、勾选)因此与同行输入框在同一条中线上;控件默认铺满控件槽,不写 `className="w-full"`。
- 水平标签(`labelPlacement="start"`)右对齐,单行截断;标签列宽见 `FormLayout labelWidth`。

紧凑编辑区的校验消息不占版面:明细表格单元格(EditableTable 表格形态)与 RepeatableRows 行内排版里没有可见标签的字段,错误、警告、提示与说明**不写在控件下方**——控件红框,悬停 / 聚焦控件时在控件上方浮出(悬停稍停即出,触屏点按;下拉打开时收起、关上后回来,日期面板在浮层之上);只有警告时控件描一圈警示色提醒,错误照常红框,中性提示不描,所在行高度不随消息变化;读屏仍经 `aria-describedby` 读到。由所在编辑区自动决定(`errorDisplay`,缺省不用写);区外的字段——带可见标签的栅格字段,以及单独用 `labelPlacement="hidden"` 的详情清单编辑态、单字段行内编辑——照旧在控件下方显示。不要在格内手写错误行、不要为错误预留空行;确需改回时写 `errorDisplay="inline"`。不拦保存的提醒(「超出可发」「高于常用价」)写 `warning`(或 antd `warningOnly` 规则),不要写成带颜色类名的 `hint`。

选择类字段是块级盒:直接放在普通块容器里铺满一行(要窄写 `w-*`),聚焦前后位置不变,不要为此在外面包 `flex`。单选选择器(Select / FieldSelect / EntityPicker / 各类 Picker)已选值永远一行,盒高 = 尺寸档控件高,长名字截断成「…」,全文在悬停 `title` 里;不要为长名字放宽列或改成多行显示。多选 / 标签模式按行增高不变。已选值省略只用于**表单与表格单元格**(宽度归列);工具条 / 筛选栏里的选择器显示完整值、按内容定宽(见「筛选行」)。

勾选项 / 开关的解释用 `Checkbox` / `Switch` 自己的 `help`(同一个「?」浮层,给了 `help` 才按需加载),不要在标签旁另放 `InfoTooltip`:? 在 `<label>` 外,点它不切换勾选;读屏名是「说明：<标签>」,不与勾选框同名;正文挂到勾选框的 `aria-describedby`。设置行的 `Switch labelPlacement="start"` 带 `help` 时顺序是「文字 ? 〔开关〕」,? 紧跟文字。`InfoTooltip` 只留给区块标题、事实行这类没有 `help` 的位置(ⓘ 在行尾 / 卡片右上角时 `align="end"`),`label` 传被说明对象的名称(不是说明正文)。

```tsx
// ✅
<Checkbox label="自动续期" help="到期前 7 天自动续一年。" testId="contract-auto-renew" />

```

悬停才显示的内容必须也能经键盘聚焦与触屏点按拿到,也不能是唯一一份关键信息。挂在已有元素上的补充信息(表格单元格的富列表、禁用按钮的原因、文字链接的口径)用 `HoverCard`,不用 antd `Tooltip` / `Popover`(不进 Esc 层栈、触屏打不开、禁用按钮上不显示);浮层里有链接 / 按钮时加 `interactive`(聚焦只显示、Tab 照常前进,↓ 进浮层);点击才开、里面有表单或菜单的用 `AnchoredPopover` / `ActionMenu`。禁用原因:库的 `Button` 用 `blockedReason`(要悬停也看到就外包同一句的 `HoverCard`,触屏点按只报按钮自己的提示),antd / 原生禁用按钮用 `HoverCard disabledReason`。

```tsx
// ✅ 禁用原因:可聚焦、读屏能读到
<HoverCard content="没有导出权限"><Button blockedReason="没有导出权限">导出</Button></HoverCard>
<HoverCard content="导出" disabledReason="没有导出权限"><AntButton disabled>导出</AntButton></HoverCard>
```

把关:`easy-ui/field-help-text`(超长 `hint`、紧跟控件的纯说明文字)。宿主自封装的字段组件(根元素是 `Field` 的组件,或声明前写 `/** @easyui-field */`)自动按 Field 处理,不用在 lint 配置里登记。

## 2. 间距只来自 Form / FormGrid / 模板

字段与字段、分组与分组之间的距离由 `Form` / `FormGrid` / `Section` / 页面模板按「行距」密度统一提供。不要在字段之间、分组之间手写 `space-y-*`、`gap-*`、`mt-*`、`mb-*`、`py-*`。

「行距」偏好有三档:`compact` 紧凑(缺省)/ `cozy` 适中 / `comfortable` 宽松。字段行距、标签到控件、分区间距、卡片 / 对话框 / 页头内边距、antd `Form` 间距都跟随它,数值表见 `docs/DESIGN-SPEC.md` §1.8;控件高度不随档位变(`CONTROL`)。宿主不要为「更松 / 更紧」手写间距,用户在「外观 → 行距」里切档;antd `Form` 的 `itemMarginBottom` / `verticalLabelPadding` 由 `EASY_ANTD_COMPONENTS` 与 `easyAntdFormToken(density)` 给出,不要在宿主 `components.Form` 里改回去。`FormGrid` 里没有提示 / 错误的字段不渲染消息槽;报错的字段只在自己的槽里留一行(18px)。

```tsx
// ✅
<Form onSubmit={save}>
  <FormGrid>
    <Field label="客户名称" span={2}><Input /></Field>
    <Field label="联系人"><Input /></Field>
    <Field label="签订日期"><Input type="date" /></Field>
    <Field label="备注" span="full"><Textarea /></Field>
  </FormGrid>
</Form>

// ❌ 手写间距:和库的节奏叠加,行与行忽大忽小
<form className="space-y-6">
  <div className="mb-5"><Field label="客户名称"><Input /></Field></div>
  <div className="mt-3"><Field label="联系人"><Input /></Field></div>
</form>
```

**字段落在等宽列上**:`FormGrid` / `FormLayout` / `FormSection` 正文是同一套等宽列栅格(同 Ant Design Form 栅格 / ProForm grid / SAP Fiori 表单)—— 列最小宽 12rem(`--form-col`),间距 = 「行距」偏好(`--form-gap`);列数按栅格自身宽取整(floor((W+G)/(C+G))),再等分拉伸铺满。字段跨 `1` 列(缺省)、`2` 列或 `full` 整行,按源码顺序排、放不下换行;格子**不长过跨度**,一行剩下的列留空 —— 字段宽度只看列宽,不看同行邻居,上下两行、上下两组的字段边缘对齐。没有列数、没有补满:不要写 `columns` / `pack`,不要给字段手写宽度、`w-1/2`、`col-span-*` 或自建 `grid-cols-*` 栅格;一组字段放进 `FormSection`(正文就是栅格)或 `FormGrid`,非字段内容用 `<FormGridItem>`(缺省整行;里面的 Field 不再是格子,要排字段就嵌一个 FormGrid)。栅格窄于 30rem 时单列、全部整行;≥ 30rem 一定有 ≥ 2 列,两列栅格里 `span={2}` 就是整行。`ToggleGrid` 根节点写同一对 `--form-col` / `--form-gap`,开关格与表单字段同一套等宽列。

**栅格里的标签**:每个 Field 保留一行标签带(24px),标签单行、超长截断、悬停看全文;没有标签也留同高空位 —— 同排控件的顶边与控件槽一律对齐。**整行的无标签字段不留空位**:它没有同行兄弟,空带只会把它和上一个字段隔开(「个人客户」勾选紧贴客户名称)。`span="full"` 不渲染空带;其余跨度在栅格单列(< 30rem)时空带隐藏;多列栅格里无标签字段所在视觉行没有带标签的格子时(如条件整行项把它挤到独占一行),栅格按实际分行收起空带(格子带 `data-form-row-unlabeled`),与带标签字段同行时照留。

**栅格上下文不进复合控件**:Field / FormField 的控件槽、`RepeatableRows`、`EditableTable` 的根把栅格上下文重置为「不在栅格里」—— 明细行、费用组里的 Field 不留空标签带、不取跨度类;控件里要排字段就嵌 `FormGrid`(重新打开自己的栅格)。宿主自写的复合控件会直接放进栅格时,根上包 `<FormGridScope value={false}>`。

**明细行(`RepeatableRows`)的列**:renderRow 的每个顶层节点是一列,空节点也是一列(渲染空格子、占住轨道);条件列关掉时写 `{show && <X/>}`,整列不要时节点、`columnLabels` 项与 `columns` 轨道**三处一起去掉** —— 不要用「标签留 `null`、模板少一条轨道」凑位(开发期报错)。列名只写在 `columnLabels`,必填列用 `requiredColumns` 出星号(在标签前,同 Field);行内控件不再包带标签的 Field,要报错 / 提示用无标签 `Field`(不留空带)。同一行的控件顶边一律对齐(巡检 `repeatable-row-align`)。

**分组标题不重复**:`FormSection` 只包一个字段、或标题就是抽屉 / 对话框标题时不写 `title`(`FormSection` 可以没有标题);标题要概括这一组,不要与段内唯一字段的标签同名(巡检 `section-title-redundant`)。

**栅格外同一节奏**:直接放在 `<form>` 里、不进 FormGrid 的字段,紧跟另一个字段时上方留与栅格行距相同的间距(`--ui-gap-md`),抽屉 / 对话框里的短表单不再挤在一起;不要手写 `mt-*` 去补。标签写名称,不写单位或括号说明(单位放 `unit` 后缀 / `hint`,解释放 `help`)。

表单里字段 / `FormGrid` / `FormSection` 后面紧跟的任何内容(含手写按钮行)由库自动留 `--ui-gap-lg` 的上间距(`theme.css`,`:where()` 零特异性),宿主不写 `mt-*`、不靠给表单加 `ui-stack` 凑间距;不要把按钮行包进没有间距的容器里,也不要 `mt-0` 盖掉(`field-action-gap` 会报)。

另见:任意像素微调(`mt-[3px]`、`text-[13px]`)同样禁止,用排版 token 与定高槽位。

确需例外见文末「例外」;宿主自封装的字段组件(根元素是 `Field`,或声明前写 `/** @easyui-field */`)自动视同 `Field`;整文件放行用规则选项 `allow`。

把关:`easy-ui/no-adhoc-form-spacing`、`easy-ui/no-arbitrary-type-spacing`;doctor `suggest-adhoc-spacing`(存量代码);巡检 `form-grid-lines`(字段边缘不在列线上 / 宽度不是整列 / 宽过跨度)、`form-lone-row`、`control-text-truncated`、`field-row-align`、`field-label-truncated`、`field-label-unit`。字段包装组件同样自动识别(见规则 1)。

### 表单 = antd Form + 库字段(FormField)

要校验的表单一律用 antd `Form`(从 `@easy-enterprise/ui/antd` 导入,同时再导出 `FormInstance` / `FormItemProps` / `FormListFieldData` / `FormRule`)管值、规则、联动和服务端报错,字段用 `FormField`(`./antd`)包库的 `Field*` 适配件:标签、必填星号、`help`、错误文字都是库的外观。新表单不要手写校验状态(`useState` 存错误再传 `Field error`),也不要用带样式的 `Form.Item label / tooltip / extra`;服务端字段报错用 `useServerErrors(form).setErrors(...)` 回填。

```tsx
// ✅
const [form] = Form.useForm();
const serverErrors = useServerErrors(form);
<Form form={form} name="product" onFinish={save}>
  <FormField name="code" label="编码" help="创建后不可修改" rules={[{ required: true }, { max: 20 }]}>
    <FieldInput />
  </FormField>
</Form>

// ❌ 手写校验状态 / antd 的标签与说明外观
<Field label="编码" error={errors.code}><FieldInput value={code} onChange={...} /></Field>
<Form.Item name="code" label="编码" tooltip="创建后不可修改" rules={[...]}><Input /></Form.Item>
```

不需要校验的筛选栏、单个开关仍可直接用 `Field`。

`Form` 只从 `@easy-enterprise/ui/antd/form-field`(或 `/antd`)引入,不直接从 `antd` 引入(门禁 `no-direct-antd-form`)。库的表单与文本输入缺省 `autoComplete="off"`,不弹浏览器输入历史;宿主不逐个字段写 `autoComplete="off"`。登录 / 改密码等凭据字段写明 `autoComplete`(`username` / `current-password` / `new-password` / `one-time-code`),显式值与 `type="password"` 不被覆盖。

从 `Form.Item` 改过来时,这几处能编译但行为会变,逐个改:
- antd `Form.Item help` 是**替换错误文字**的状态文案,`FormField help` 是标签旁的 ? 说明 —— 状态文案(「上传中…」)放控件自己或 `hint`。
- 子节点要换成 `Field*` 适配件:裸 `<Input/>` 只拿到 id,没有 aria-describedby / aria-required。
- 必填的读屏表达由库负责:能写 `aria-required` 的控件(输入框、选择、开关、ChoiceList 的 radiogroup)写在控件上;勾选组 / 分段切换写不了,Field 在标签里补读屏「必填」。宿主自写的组控件(`role="group"` 等)调 `useFieldControl(own, { labelable: false, ariaRequired: false })`(antd 组合控件用 `useAntdFieldProps(own, { … })`),组名用 `aria-labelledby` 指向 Field 的 `labelId`。
- Form 上的 `layout="horizontal"` / `labelCol` / `labelAlign` / `colon` / `requiredMark` 不作用于 FormField,标签位置用 `FormLayout labelPlacement="start"`。
- `hasFeedback` / `validateStatus` 没有对应物(异步校验中保留上一次错误,不出转圈)。
- 显式 `required` 只出星号不校验,要校验写 `rules={[{ required: true }]}`。
- 同页有两张表单时给 `Form` 起 `name`(否则 FormField 给 id 拼唯一后缀,antd 按 id 找元素的兜底就找不到)。

表单里的几类特殊字段,一律走 `FormField`,不要在宿主里另写变通:
- 勾选:单个布尔用 `FieldCheckbox`(`FormField` 自动按 `checked` 取值,**不写 `valuePropName`**),多选用 `FieldCheckboxGroup`(`string[]`,真正的 `role="group"`)。不要在 FormField 里放裸 antd `Checkbox` / `Checkbox.Group`,也不要把库的 `Checkbox` 手工接 `valuePropName="checked"`(不跟随 Form 禁用、没有错误态)。
- 保存型的是/否项 = `FormField label` + 不带文字的 `FieldSwitch`:开关在与输入框同高的控件槽里垂直居中,右侧缺省不跟状态文字(开关旁已有字段标签);确要「开启 / 关闭」时显式写 `showState`(英文 On / Off;`labels={{ switchOn, switchOff }}` 覆盖)。不带框、不做成输入框样式,Switch 本身尺寸不变(32×18)。需要保存的布尔都这样写;**立即生效**的开关列表用 `ToggleGrid`,不放进表单,更不要与输入框混排。
- 「高级设置」/ 不常用的一组字段:`<FormSection collapsible>`(标题行即披露按钮,缺省收起,没给标题时是「高级设置」),不要用描边 / 幽灵按钮当披露开关,也不要折叠整叠卡片。需要外层记住展开状态时用受控 `open` / `onOpenChange`。
- `EditableTable`:控件列表头必填星号在标题前;明细列按值类型声明 `kind`(`money` / `quantity` / `percent` / `date` / `code` / `select` / `picker` / `text`),不手写宽度;只画文字 / 行内链接的编辑器列写 `cell: "display"`;列 `useMemo` 的依赖只放文案、语言与列结构,逐行数据在 `editor` / `render` 返回的小组件里读;固定行集合的策略矩阵用目录模式 `catalog`(无增删行、无拖柄)。单元格里的解释放列头 `InfoTooltip` / `help`,不在输入框下面放 `hint`。

`Checkbox` 视觉盒与 `ChoiceList` 圆点 16px(`size-4`,内点 6px),触控热区不变(`easy-hit` 44px);`Switch` 保持 32×18。勾选 / 开关行在栅格控件槽里不被拉伸(`justify-self-start`),点击区只在自己的一行内。

## 3. 徽标(Badge / StatusBadge)只表示状态、计数、异常

- 只用于**状态**(草稿 / 待审批 / 进行中)、**计数**(未读 3)、**异常**(逾期、同步失败)。普通属性(客户类型、行业、负责人)用纯文本。
- 徽标只给需要人关注的流程状态、计数、少见的异常标记;**正常态一律文字**(`defineStatusMap` 写 `tone: "none"`,内置表里 approved / active / paid / completed 与终态 archived / closed / cancelled / inactive / disabled 等已是 `none`;草稿 `draft` 仍是淡色徽标)。`none` 经 `StatusBadge` / `statusColumn` 渲染为 `text-ink-soft` 纯文字(不换行);`ActiveBadge` / `EnabledBadge` 开 = 淡色文字、关 = 更淡的文字;实时 / 当前版本这类标记同理是文字,不画徽标);数值列(金额 / 数量 / 计数,`easy-ui/no-badge-in-numeric-column` 把 `align: "right"` 的列也算)**永远不放徽标**;日期这类非数值单元格里确需标记时,徽标放在值的**左侧**。
- 文字要短(约 6 个汉字 / 14 个英文字符以内);长了就是说明,改用纯文本。
- **不要单独占一行**,也不要紧跟标题当装饰;状态徽标放进 `PageHeader` 的 `status`,表格里用 `statusColumn`。
- 一张卡片 / 一行最多 3 枚;不要靠堆标签表达分类。
- 同比、环比这类增减**必须带基线**(「较上月 +12%」),不要只留一个孤零零的 `+12%`。
- 色调只有一套语义名(`Badge`、`ListRow` 圆点、`defineStatusMap` 通用):`success` / `warning` / `danger` / `info` / `neutral` / `progress` / `muted` / `action`。其余色调名由 `easyui-doctor --suggest` 的 `suggest-badge-usage` 标出。
- 来源 / 类型 / 种类 / 渠道 / 角色 / 范围 / 标签 / **题型**这类**属性用普通文字**(`text-ink-soft`),不要用徽标显示,**没有题型例外**。管理员、已开启二次验证、数据范围这类事实也是属性:放专门的列 / 描述列表,用文字写。
- antd `Tag` 不当徽标用:状态走 `StatusBadge` / `EnabledBadge`,属性走文字;`Tag` 只留给输入框里可删除的标签(`closable`,如 `FieldTagInput`)。
- `Section` 的 `badge` 槽只放状态(`StatusBadge` / `EnabledBadge`)或计数,不放属性。

```tsx
// ✅
<PageHeader title="订单 SO-2026-018" status={<StatusBadge status="pending" map={ORDER_STATUS} />} />
<Delta value={0.12} caption="较上月" />

// ❌
<div><Badge tone="info">重点客户</Badge></div>               {/* 单独一行的装饰标签 */}
<Badge tone="info">华东区 · 制造业 · 年度框架客户</Badge>   {/* 长文案 + 分类标签 */}
<Field label="来源"><Badge tone="neutral">线上</Badge></Field>  {/* 属性用文字 */}
<Tag color="blue">管理员</Tag>                              {/* antd Tag 当徽标(antdTag) */}
```

把关:`easy-ui/badge-usage`(含 `attributeBadge` / `deltaBare` / `antdTag`)、`easy-ui/no-badge-in-numeric-column`、`easy-ui/page-header-slots`;doctor `suggest-badge-usage`。

## 4. 按钮:一个区域只有一个主按钮

**强调由位置决定,不由宿主挑**:同一类动作在哪儿出现,就是哪一档;列表 / 表格 / 标题带的动作 API 不接受别的档位。

| 位置 | 档位 | 怎么写 |
|---|---|---|
| 页面 / 对话框 / 侧滑的提交(每个区域一个) | `primary` 填充 | `FormFooter` / `DialogFormActions` / `SaveBar`;页头主动作 `<Button variant="primary">` |
| 卡片 / 分区标题带的命令(「新建」「全部审核并制单」) | `outline` 描边 | `CardHeader actions={[{ key, label, variant: "outline" }]}` |
| 卡片 / 分区标题带的跳转(「查看全部」) | `link` 文字链接(缺省) | `CardHeader actions={[{ key, label, href }]}`;标题带没有填充主按钮 |
| **列表与表格的每个行动作** | `link` xs 文字链接;删除 `ghost-danger` | `ListRow actions` / 表格 `actions={{ title, items }}` / `actionsColumn(col, { items })`:`RowAction[]` 没有 `variant`,排第一个就是主动作,最多露出 2 个(表格可写 `maxInline: 3`)、其余进「⋯」 |

- 行动作不再有填充 / 描边按钮:「办理」「确认出库」「审核」与「查看」同为文字链接 —— 主动作靠排第一,不靠颜色。`RowAction` 写 `variant` 编译不过;表格操作列**没有宿主 `render`**:`actions={{ title, items, note? }}` / `actionsColumn(col, { items, note? })` 是唯一写法,本行无动作时的说明(「已锁定」)写 `note`(只收字符串,画成弱化的 `RowActionText`)。门禁 `easy-ui/no-hand-built-actions-column`:手写的操作列(列对象 `key` / `dataIndex` 为 `action(s)` / `op(s)` / `operation(s)` 且带 `render`,`.ts` 列文件同样管)即报;`easy-ui/row-action-emphasis`:列 `render`、`ListRow actions` / `below` 里的 `<Button>` 不是 link / ghost-danger 即报(没写 `variant` 按缺省 outline 算;行里点开的对话框 / 侧滑不算)。`EditableTable` 的行动作同样是文字链接(删除 `ghost-danger`)、列居中。不可用的动作写 `blockedReason`(置灰仍可聚焦,点了说明原因)。
- 行动作列:`ListRow` 的操作列(同一列表共享最宽列宽)水平居中;表格 `actionsColumn` 的各行动作按列对齐(从右数同一位置同一列),整块与表头标题居中(见 §8)。相邻动作的文字间距 14px,由库给,宿主不加间距。
- 其余区域的层级 `primary` > `secondary` > `outline` > `ghost`。每个区域(页头、表单底部、对话框)**至多一个** `variant="primary"`(动作色填充)、**至多一个** `variant="secondary"`(链接色浅底,第二重要的动作,如「保存草稿」);其余用 `outline`(默认)或 `ghost`(文字按钮);行内「查看 / 详情 / 打开」用 `variant="link"`(无盒、动作色字、悬停下划线,Ant `type=link`)。危险操作用 `danger` / `ghost-danger`(删除触发器、行内「删除 / 移除」)。对话框「取消」用 `ghost`(同 `DialogFormActions`),不用 `secondary`。
- 图标按钮(`iconOnly`)不传 `variant` 时是 `ghost`(无描边方块),需要描边时显式 `variant="outline"`。格子里可点的名称(页面名、姓名)用行内链接 `variant="link" inline`(无内边距,见 §8),不要用负外边距对齐。
- 按钮盒没有最大宽度。长标签在标签层(`data-part="button-label"`,`BUTTON_LABEL_CLASS`)上省略:同一行的输入框等控件压不窄按钮(盒默认 `min-w-fit`,宿主不用再写 `shrink-0`),只有容器本身比文字窄时才出省略号、图标不动;巡检 `control-text-truncated` 同时量按钮文字(容器封顶的除外);`title` 只在标签真被截断时出现,或宿主自己传。一排按钮(工具栏、表格操作列)在容器上加 `BUTTON_LABEL_CAP_CLASS`(12em)封顶;Toolbar 与库的表格已经加了。独立 / `w-full` 按钮不要封顶。
- `<Button href>` 看起来仍是按钮(缺省描边)。文字链写 `variant="link"`,必须显式。宿主自建 `<a>` / 路由 Link 用 `buttonClasses()` 取同款样式,文字包进 `<span className={BUTTON_LABEL_CLASS}>` 才有省略。
- 提交栏用 `FormFooter`,不要自己 `fixed bottom-0`。一页只用一个底栏插槽:
  - 整页表单(`FormPageTemplate`)用模板的 `footer`:它在整个表单列滚动期间都吸底;里面的 `FormLayout` 不再传 `footer`(那条只在 `FormLayout` 本身可见时吸住)。
  - 卡片、对话框里的表单和独立的 `FormLayout` 用 `FormLayout footer`;按权限显示时直接写 `footer={canEdit && …}`,为 `false` 时整条不渲染。
- 整页设置(多组字段、改完再存)用 `SaveBar`:`dirtyCount > 0` 才渲染,吸底,文案「N 项改动」+「放弃」(`secondary`)+「保存」(`primary`, `busy`)。不要每张卡一个「保存」,也不要自己 `fixed bottom-0`。一页只有一个 `SaveBar`。即时生效的开关不要走这条栏。`SaveBar` 与 `FormFooter` 同一套表面(`bg-paper`、顶发丝、`shadow-raised`,无模糊)和同一套 sticky / `scroll-padding` / `offsetBottom`。SaveBar 是具名区域,改动计数经常驻 status 节点播报;保存 / 放弃卸栏后焦点回到进栏前的位置。
- 从列表进入详情后要逐条上一条 / 下一条:用 `RecordNavigator`(悬浮在底部居中,按钮永远最左,键盘 ← / →;行数不写死:缺省 `layout="auto"` 放得下就一行,放不下副组〔记录名 · 队列名 · 动作 · 返回〕整组换到第 2 行,主组〔按钮 · 计数 · 位置〕永不拆开;确需固定行数才传 `layout="single"` / `"stacked"`;只有按钮 + 计数 + 位置时传 `size="compact"`,位置用 `<RecordNavigatorPosition segments={…} />` 分段呈现并给各段 `reserve`(总页数、每页条数),不要自己拼带空格的「第 1 页第 4 个」字符串;计数不是字符串时传 `counterReserve`;换队列时传 `resetKey`(队列 id)),序列由宿主算好交进去,不要自己 `fixed bottom-*` 拼一条、也不要让导航条宽度随当前记录变化(宽度只取决于队列:计数 / 位置按总数位数占位、记录名定宽槽)。悬浮版自己按几何让开吸底的 `FormFooter` / `SaveBar` 与 AppShell 版权页脚(滚到底也不压「取消 / 保存」),宿主自建的底部动作条加 `data-easy-float-avoid` 即可,不要给导航条手调 `bottom` / 抬升;收起(停靠到右边缘,点击按钮或触屏向右滑动)缺省开、状态库内记住,不要宿主自己做「隐藏导航条」开关,要分开记就传 `storageKey`。回到列表要定位刚看过的那一行:表格上传 `highlightRowKey`,不要手写 `scrollIntoView` + 计时闪烁。
- 顶部或底部的状态提示悬浮条(如「身份模拟」警示条 + 操作按钮):用 `FloatingBar`(`edge="top" | "bottom"`,与 `RecordNavigator` 共用同一套右边缘停靠、触屏右滑收起、焦点交接与 `storageKey` 持久化;不占文档流高度,窄屏自动换行且宽不超过 `视口 − 2rem`;警示等状态传 `tone`、`dockIcon`、`dockLabel`,停靠标签保留色调并以 `dockLabel` 作无障碍名称与悬停 `title`),不要在宿主里手写 `fixed top-*` 浮条。
- `FormFooter` 白底(`bg-paper`)+ 顶部分隔,卡片内不换灰底;页级吸底再加轻阴影。不要给卡片底栏写 `bg-paper-deep`。
- 筛选 / 操作行用 `Toolbar`:控件尺寸跟随上下文(`ControlSizeProvider`;没有则 md)。紧凑筛选行才传 `size="sm"`。不要把 Toolbar 里的控件写死 32px。
- 动作进行中用 `busy`:提交、导出,以及用户点的「刷新」/「重试」/重新加载(文案不变,不换成「刷新中…」,转圈即信号);`Button` / `MenuButton` / `SplitButton` / `DialogFormActions` / `AppErrorState retry` 与 `Form` / `Dialog` / `SlideOver` 是同一个词。`loading` 只给容器(`DataTable` / `ChartCard` / `DataRegion` / `TableCards`)的数据加载。刷新按钮可直接绑容器的取数标志,被动取数时同样转圈并防连点;按钮 `busy` 与容器自己的 `loading` 可以同时出现,不需要额外状态。

```tsx
// ✅
<FormFooter>
  <Button variant="outline" onClick={cancel}>取消</Button>
  <Button type="submit">保存</Button>
</FormFooter>

// ✅ 整页一个吸底栏
<SaveBar dirtyCount={dirtyCount} onSave={save} onDiscard={discard} busy={saving} error={saveError} />

// ❌ 两个主按钮并列,抢视觉重心
<Button variant="primary">保存</Button>
<Button variant="primary">提交审批</Button>
```

```tsx
// ✅ 表格行动作:结构化,库画 xs 链接 + 「⋯」
<ClientTable actions={{ title: "操作", items: (row) => [{ key: "audit", label: "审核", onSelect: () => audit(row) }, { key: "assign", label: "分配", onSelect: () => assign(row) }] }} … />

// ❌ 手写操作列,格子交给宿主组件(里面的按钮门禁看不见)
const columns = [..., { title: "操作", key: "actions", render: (_, row) => <AuditButtons row={row} /> }];
```

把关:`RowAction` 类型(没有 `variant`)、`easy-ui/row-action-emphasis`;评审(渲染时 `Button` 自身不限制数量);巡检 `page-save-buttons`。

## 5. 选中态由库提供

分段切换用 `SegmentedToggle`,页签用 `TabList`,表格行选中、菜单当前项都走组件自带的 `selected` / `aria-selected` 状态。不要用 `className` 手写「选中就加深背景 / 描边」。

单选组怎么选:同一数据换视图(列表 / 看板、周 / 月)用 `SegmentedToggle`;表单里 2–4 个短选项用 `FieldSegmented`;选项多、要换行或要一句说明用 `ChoiceList`(`layout="grid" columns` 分列,手机宽度自动单列;`variant="button"` 紧凑胶囊、不带说明)。弹层里挑起点 / 模板这类只需要名称的长列表用 `variant="compact"`(无框单行,分组小标题由页面放)。单选行的行操作(重命名、删除)放进该项的 `actions`,不要放在行旁边。antd `Radio.Group optionType="button"` → `ChoiceList variant="button"`(`options` 的 `label` 改 `title`)。

即时生效的多路开关(采集阶段、各来源暂停等)用 `ToggleGrid`:名称(+ 一行说明)在左、`Switch` 在右,与 `FormGrid` 同一套等宽列(列最小 12rem、等分拉伸),窄容器(< 30rem)单列拉满。不要通栏「名 | 开关」长行,也不要与输入框混排。需要点保存才生效的布尔用 `FieldSwitch`(控件槽与输入框同高,带「开启 / 关闭」文字)。`busy` = 请求在途:开关保持可聚焦(`aria-busy` + `aria-disabled`,变更被拦住),不要用原生 `disabled` 表示 busy。

```tsx
// ✅
<SegmentedToggle aria-label="视图" value={view} onChange={setView} options={[{ value: "mine", label: "我的" }, { value: "team", label: "团队" }]} />

// ✅ 即时开关
<ToggleGrid items={stages} onChange={(key, next) => apply(key, next)} />

// ❌
<button className={view === "mine" ? "bg-blue-100 border-blue-500" : "bg-white"} onClick={() => setView("mine")}>我的</button>
```

把关:颜色相关见第 10 条;评审;巡检 `toggle-list-wide`。

## 6. 空状态用 EmptyState

列表无数据、搜索无结果、前置条件未满足都用 `EmptyState`(`kind` 区分),给出标题与下一步动作;不要手写居中灰字。表格自带空态文案,直接传 `empty`。

- `EmptyState` 在任何位置(卡片、列表页表面、表格 `empty`、页签正文、工作台卡)缺省**居中**,文字、配图、操作一起居中;不要为了居中或左对齐给它加 `className`。
- 一行内联的空文案(字段旁、标题行)才用 `align="start"`(caption、弱化、左对齐);详情卡的空区块优先 `Section empty` / `CardHeader empty`。
- 标题 / 说明分级由 `size` 决定(缺省 `section`),不要给标题或说明加字号类。`EmptyState`:`section` / `page` = 标题 16 semibold + 说明 14,`compact`(表格、列表、侧栏里的小块)= 标题 14 medium + 说明 12;整页 `size="page"` 标题为 h2。`AppErrorState` 缺省也是 `section`;整页 `size="page"` 标题为 h1(22 / 16),与 EmptyState 字号不同。
- 插画用 `EmptyIllustration`,不要自己降低透明度(描边 55% 墨色 + 16% 链接档填充)。

```tsx
// ✅
<EmptyState kind="noResults" title="没有符合条件的客户" actions={<Button variant="outline" onClick={reset}>清除筛选</Button>} />

// ❌
<div className="py-10 text-center text-gray-400">暂无数据</div>
```

把关:评审。

## 7. 页面结构:模板 + PageHeader

整页用模板:`ListPageTemplate`(列表)、`DetailPageTemplate`(详情)、`FormPageTemplate`(整页编辑)、`SettingsPageTemplate`(设置,分组用 `SettingsGroup`)、`WorkbenchTemplate`(工作台)。区域之间的间距归模板,不要再包一层 `div` 加 `mb-*`。

**列表页只有一种版式,自上而下五层:**

1. **页头** `PageHeader`:标题(状态、数据截至)、分区页签 `tabs`、`actions`(新建、导出、更多)。不放视图页签,也不放任何切换 / 筛选控件(`TabList`、`SegmentedToggle`、`FilterBar`、宿主的开关类切换)。
2. **视图页签** `ListPageTemplate views`:`TabList inset`,在列表卡片顶部、靠左,下划线到卡片两边;列表本体包一层同 `idBase` / `activeKey` 的 `TabPanel`(选中页签的 `aria-controls` 指向它)。
3. **筛选行** `ListPageTemplate filters` = `FilterBar`,左侧按 范围 → 状态快筛 → 负责人 → 期间(`PeriodPicker`)→ 其它 排列。
4. **筛选行右侧** `FilterBar trailing`,按 业务线(全部 / 内贸 / 外贸)→ 显示方式(列表 / 时间线 / 日历,人民币 / 原币)→ 列设置(`useColumnSettings().trigger`)排列;表格上方不再另起工具条。
5. **列表** 表头(逐列搜索 / 筛选 / 排序)/ 卡片。

检索式输入框用 `QueryInput`。额外按钮走 `trailing`(与「检索」「重置」同一 md 控件高;宽时同在首行,窄容器里动作组可再折行),不要在组件外再包 `min-h-9` 或另起一行 flex 去对齐。

手机(紧凑版式):筛选行只留第一项,其余收进「筛选」开关(数字 = 收起里生效的条件数),trailing 留在外面;已选条件照常显示为可清除的标签。卡片列表的列筛选并进同一个「筛选」开关(卡片上只留排序),一页只有一个「筛选」,并入的控件与筛选行同一尺寸档(缺省 sm)。`ListPageTemplate` 自动接线;不用模板的卡片配方列表页(`Card flush` + `TabList inset` + `FilterBar` + `DataTable`)在卡片里用 `FilterMergeScope` 包住 FilterBar 与表格,一个列表一个 scope:

```tsx
<Card flush phoneSurface="plain"><TabList … inset /><FilterMergeScope>…<FilterBar … /><DataTable … />…</FilterMergeScope></Card>
```

日历视图的周 / 月切换:筛选行已有显示方式位时,`DateCalendar viewSwitch={false}`,把 `CalendarViewSwitch`(同一控件、同一 `data-view-option`)放进 `FilterBar trailing`,不另写一份。

筛选行与卡片标题行筛选 / 工具条里的选择器按内容定宽、显示完整的已选值(`FilterBar` 控件行与 `BlockHeader` / `CardHeader` 的 `filters` / `toolbar` 都是 `ContentSizedScope`,宿主自排的工具条行根上包 `<ContentSizedScope value>`)。宿主**不要**在这些选择器上写 `w-*` / `min-w-*`(写了库就不再定宽,长选项照样被截);异步 / 远程搜索的选择器(`EntityPicker` 等)宽度不随选项走,需要时给固定宽;自写控件用 `controlContentWidth(texts, size)`。

筛选行里的控件同一族外形:可开关的筛选芯片(`FilterToggleChip`)与输入框、下拉、`SegmentedToggle` 一样用控件圆角,尺寸随 `FilterBar size`;全圆角胶囊只留给第二行可清除的已选条件(`FilterChip`)和已保存的搜索(`RemovablePill`)。`FilterBar` 只有 `trailing`、没有左侧筛选控件时不占一整行空白:`ListPageTemplate` 有视图页签行(`views`)时 `trailing` 经 `TrailingSlot*` 上下文自动并进页签行右端(宿主包装组件同样生效),否则回退为靠右的单独一行。自己的表面有页签行时用 `TrailingSlotScope` + `TrailingSlot` + `TrailingSlotConsume` 声明尾槽;页签行右端有固定内容用 `TabList trailing`,卡片标题行用 `CardHeader toolbar`。

筛选行放不下时**整个控件换行,不削控件**:桌面一行里控件不收缩,靠右的 `trailing` 最先换到下一行。`SegmentedToggle` 按内容定宽,只有父容器确实放不下整条轨道时才横向滚动(`data-overflowing="true"`);筛选行里出现滚动说明选项太多 / 文案太长,换成下拉或拆行。带异步计数的状态快筛传 `countDigits`(预期最大位数),计数到达前留等宽空位;取不到计数时不要传。不要给筛选控件的祖先加 `overflow-hidden` 去「收住」溢出,那只会把控件削掉一截。把关:巡检 `control-clipped`、`control-text-vertical`。

**筛选控件归属与卡片内落位:**
1. **筛选跟表走**:筛选控件紧贴它所筛选的那张表格 / 列表;不要把只筛下方某张表的 `FilterBar` 提到 KPI `StatGrid` 或无关区块之上(除非真的同时作用于下方全部区块)。
2. **带标题卡片内筛选进 `CardHeader filters` / `toolbar`**:带 `CardHeader` 的 `Card` 内,1–2 个短筛选 / 切换控件(`SegmentedToggle`、`FilterToggleChip`、短 `Select`、`FilterBar` 及宿主封装的 `ListFilterBar` / `MoneyModeToggle` 等,可通过 `extraComponents` 扩展)一律放进标题行与标题同行(自动 `size="sm"`、永不收进「⋯」),**不得**作为 `<CardBody>` 或 `<CardInset>` 的首个子节点单独占一行(门禁 `easy-ui/no-lonely-card-filter`)。**左右分工**:筛选芯片 / 快筛放左侧 `filters`(紧跟标题 / 计数 / 徽标之后、留白之前,不随标题截断,窄宽时折行靠左);搜索框、视图切换与动词动作留在右侧 `toolbar` / `actions`,不把筛选芯片和动作按钮混在同一侧。
3. **页签卡片顶行右侧用 `TabList trailing`**:卡片顶部是 `TabList` 时,跨页签共用的短切换(如原币 / 本位币、显示方式)放进 `TabList trailing`(与页签同行靠右,底线不断开;配 `overflow="menu"` 时先扣除 `trailing` 宽度再把溢出页签折进「+N」)。

详情页:页头卡就是 `DetailPageTemplate header` 里的一个 `PageHeader`(返回、标题、状态、`titleExtra`、`facts`、操作、页签),不再手画摘要卡,其余单据要素放正文;正文里卡片的页签用 `Card flush` + `TabList inset`(下划线到卡片边、文字与内容对齐)。正文(`children`)与侧栏(`side`)都是纵向栈,多张卡片 / 提示条之间自带 `--ui-gap-lg`:直接平铺,不要再包 `ui-stack-lg` 或手写 `mt-*`;对齐审计 `card-stack-gap` 查粘连。

卡片与分区正文缺省内缩:贴边 `<Card flush>` 里的 `<CardBody>` 与 `Section` 正文共用同一套内部内缩帧(`./primitives/card-body-frame` 的 `CardBodyFrame`:`useCardInset("x")` + `CardInsetScope`),名值清单 / 表单 / 短文自动补回卡片左右内边距,不要再手包 `CardInset`;`<CardBody>` 放贴边表格 / 列表时显式传 `<CardBody flush>`(在 `<Card flush>` 内退出水平内边距,在普通 `<Card>` 内经 `CardBleed` 负外边距出血到卡片边;或直接把表格作为 `<Card flush>` 子节点),`Section` 正文直接放表格 / 卡片列表时自动出血,其他要贴边的内容传 `bodyFlush`(在普通 `<Card>` 内同样经 `CardBleed` 出血到卡片边)。空卡优先用标题行一行弱化「暂无…」(`Section empty` / `CardHeader empty`,此时不画底部分隔线;不带 `empty` 的纯标题 `md` / `lg` 卡片传 `divider={false}`);带说明、操作或前置条件的 `EmptyState` 留在正文,不要为了压高度丢掉动作。正文里的 `EmptyState` 一律居中,只有字段级一行内联空文案才显式 `align="start"`。标题行左侧紧挨标题 / 计数 / 徽标可传 `badge`(`CardHeader badge` / `Section badge` / `BlockHeader badge`,用于标题旁的关注标记或计数;纯文字状态 `data-kind="none"` 带 `leading-[inherit]` 继承行高且对齐审计 `badge-row-height` 跳过纯文字状态)与 `filters`(`CardHeader filters` / `Section filters` / `ChartCard filters` / `BlockHeader filters`,放紧跟标题后的筛选芯片 / 快筛,位于留白之前、不随标题截断、窄宽时折行靠左、自动 `size="sm"` 且永不进「⋯」);右侧分三槽:`toolbar` 放搜索框、视图切换或常驻内联工具(靠右、排在 `status` / `actions` 左侧、不进「⋯」溢出菜单),`status` 放整张卡片的记录 / 流程状态(如审批记录的「已生效」徽标,紧贴 `actions` 左侧、垂直居中、永不进「⋯」),`actions` 放小文字动作按钮(`CardHeader actions` / `Section actions={[{ key, label, … }]}`),超过 2 个或扣除标题、`filters`、`toolbar` 与 `status` 后剩余宽度不够时收进「⋯」(窄时可以全部收进;当 `filters` / `toolbar` 与 `actions` 同时存在且窄卡放不下时,标题行允许折行),不要描边按钮和文字链接混用。`CardHeader` 没有 `action` prop,用 `filters`(左侧筛选)、`toolbar`(右侧搜索 / 工具 / 切换)、`status`(整卡流程状态)或 `actions`(动作列表)。长标题单行省略,预留不超过标题组 12rem 下限再加一段可见标题,宽卡上不要把动作挤进「⋯」;测宽层不带 testId / href。次要链接(「查看审批」)用 `CaptionLink`,不超过旁边的值。

**何时使用可折叠卡片(`Card collapsible`)**:仅用于**页面次要的历史 / 已完结记录**(如已生效的审批记录 `defaultOpen={false}`、历史变更日志),让主单据保持聚焦;页面主体内容或整叠普通卡片不要做成折叠。折叠开关是 `CardHeader` 标题区(前置箭头 + `aria-expanded`),右侧 `toolbar` / `status` / `actions` 独立可点不触发展开收起;收起时标题带不画底部分隔线,正文保持挂载(`keepMounted`)不丢失内部状态。可折叠卡片**不能再整卡可点**(`href` / `onClick` 不生效,开发环境报错);要跳转用 `actions`。标题带用宿主组件包装时放在第一个子节点,或用 `markCardHeader` 标记(包装组件渲染 `CardHeader` 并原样转发 props)。

```tsx
// ✅ 列表页五层
const columnSettings = useColumnSettings({ columns, columnStorageKey: "customers", testId: "customers" });
<ListPageTemplate
  header={<PageHeader title="客户" dataAsOf={<DataAsOf at={syncedAt} />} actions={<Button>新建客户</Button>} />}
  views={<TabList idBase="customer-views" aria-label="视图" tabs={views} activeKey={view} onSelect={setView} inset />}
  filters={
    <FilterBar trailing={<>{lineFilter}{displayMode}{columnSettings.trigger}</>} chips={chips} activeKeys={activeKeys}>
      {scope}{status}{owner}<PeriodPicker value={period} onChange={setPeriod} />{other}
    </FilterBar>
  }
>
  <TabPanel idBase="customer-views" activeKey={view}>
    <DataTable columns={columns} columnSettings={columnSettings} … />
  </TabPanel>
</ListPageTemplate>

// ❌ 手搭页面骨架 + 页头塞单据要素 / 视图页签与切换控件放页头
<div className="p-6 space-y-4"><PageHeader title="客户" views={<TabList … />} actions={<SegmentedToggle … />} /></div>
```

**贴边列表的正文(`surface={{ flush: true }}`,0.87)**:卡片表面上,正文区(`children`)里表格以外的内容 —— 汇总行、说明文字、空状态、骨架 —— 自动补回卡片水平内边距,与筛选条同一左缘;表格(`.eui-table` / antd Table)与卡片列表仍直达卡片内缘(包在 `TabPanel`、`KeepPreviousFrame`、Fragment 里同样生效)。宿主直接把汇总行放进 `children`,不要包 `CardBleed`,也不要再手写 `px-*` / `CardInset`;正文里嵌套的卡片、`CardBleed`、表格里的表格不受影响。手机上无卡片外观时(`framed="desktop"`)与筛选条一样不补。

列表版式把关:`easy-ui/page-header-slots`(`actions` 里出现 `TabList` / `SegmentedToggle` / `FilterBar` 即报,按钮打开的浮层(`SlideOver` / `Dialog` 等)里的不算;宿主切换控件用 `extraFilterComponents` 追加;`views: "forbid"` 禁止页头 `views`)、对齐审计 `list-filter-left` / `list-flush-edge` / `list-flush-cell-inset` / `list-flush-body-text` / `list-views-edge` / `header-content-gap` / `page-header-facts`。

**新建 / 登记 = 右侧滑窗 `SlideOver`**,不跳整页、不用居中 `Dialog`:用户留在列表上,保存后关闭滑窗、提示并刷新列表(单据类需要时再跳到详情)。宽度按表单复杂度选 `size`:sm 28rem(单列,字段都整行)、md 36rem(2 列)、lg 42rem(≈ 3 列,正文出现常规滚动条时 2 列)/ xl 46rem(3 列,带明细表或预览)、2xl 60rem(4 列,带明细表的单据);≤ 3 个短字段的动作不开抽屉,用 `FormDialog`;手机一律满宽。字段排在等宽列栅格上(规则 2):缺省 1 列,宽内容写 `span`(见下表),不写列数;栅格量的是自身宽度(= 面板减内边距),两档行距下 sm(28rem)全部整行、md 2 列、lg ≈ 3 列(常规滚动条占掉 15–17px 时 2 列)、xl 3 列、2xl 4 列(2xl 正文降到约 51rem 之前都是 4 列)。表单有改动时关闭(×、Esc、遮罩、页脚「取消」)先问「放弃未保存的修改？」:`SlideOver` 传 `confirmClose={{ when: dirty }}`,页脚「取消」用同一个 `useGuardedClose(onClose, guard)` 的 `requestClose`。`Dialog` 只用于确认、填写原因、短提示;`FormPageTemplate` 只留给整页编辑流程,不再用于新建。

只读详情滑窗的页脚只放业务动作(提交、撤回、删除等),不放「关闭」:右上角 ×、Esc 与遮罩已能关闭;没有动作就不要页脚。表单滑窗页脚的「取消」保留(带放弃修改确认)。

| `span` | 宽度 | 用于 |
| --- | --- | --- |
| `1`(缺省) | 1 列(≥ 12rem) | 输入、选择、实体选择、日期、时间、数字(带不带单位)、金额、开关、勾选、颜色 |
| `2` | 2 列 | 长内容:客户等法定名称、URL / 长编号、标签输入、日期区间、日期时间;两列栅格里就是整行 |
| `full` | 整行 | 多行文本、地址、省市区、上传、勾选组、单选行组、穿梭框、明细行 / 可编辑表格、提示条;**标签在左(start)的字段一律整行**(库自动) |

格子不长过跨度:字段按源码顺序排,一行放不下下一个字段就换行,行尾剩下的列**留空**(上下行列线照旧对齐)。不要为了凑满一行改 `span`,也不要用宿主格子 / `grid-column` 去拉宽字段(巡检 `form-grid-lines` 报「宽过跨度」)。宿主自己排进栅格的格子用 `useFormGridCellProps(span, minSpan?)`(类 + `data-form-span` / `data-form-span-min`)。栅格窄于 30rem(手机、24rem 的缺省窄抽屉、sm 侧滑)时一律单列整行。`FormField` 包库的 `Field*` 适配件时不写 `span` 就取适配件的缺省跨度。`FormLayout labelPlacement="start"`(设置类表单)标签右对齐、列宽缺省 8rem(`labelWidth` 6 / 8 / 10rem);字段宽包含标签列,所以栅格里的 start 字段**一律整行**(设置行)。不要把 start 字段放进宿主自己的窄盒子(巡检 `field-start-control`)。

**弹性跨度 `minSpan={1}`**(只对 `span={2}` 有意义):2 列字段只在「收成 1 列能把下一行唯一的字段提上来」时收成 1 列;下一行 ≥ 2 个字段、下一行是整行项、或没有下一行都不动,只收不放,格子照旧落在列线上。只给**长名称的单值选择器**声明(客户、供应商法定名称:4 列抽屉一列 ≈ 11 个汉字,够放大多数名称,收窄后悬停看全文;文字输入框收窄后没有悬停全文,不要声明);收窄后它必须和提上来的字段同一行,会跳进更上一行空列时不收;**区间、日期时间、标签输入不要声明**(收成 1 列放不下)。宿主包装件在类型上声明一次:`withFormFieldDefaultSpan(CustomerPicker, 2, { minSpan: 1 })`;字段上显式写 `span` 时标记的下限作废,要保留就同时写 `minSpan={1}`。格子带 `data-form-span-min="1"`,收窄时带 `data-form-span-shrunk`(布局副作用按解析后的列数写,宿主不要自己写)。宿主自己的格子用 `useFormGridCellProps(2, 1)`。

`span` 只对栅格的**直接**格子生效(占宽类限定 `[data-form-grid-body]>`):Field 外面包了宿主自己的 `div` 时占宽不生效,也不会在宿主网格里跨出隐式列。栅格里放非字段内容用 `FormGridItem`,里面要排字段再嵌 `FormGrid`;不要用宿主 div 包字段来「分组」。

控件一律铺满控件槽(控件宽 = 字段跨度);不在控件上写 `w-*` / `max-w-*`。

`FormField` 的 `span` 不写时按控件适配件的声明取缺省(`1` / `2` / `full`),写了以 `span` 为准。宿主自己的控件用 `withFormFieldDefaultSpan(Control, 2)` 声明(也可传 `(props) => span`),这是宿主包装件声明缺省跨度的唯一办法;`memo` / `forwardRef` 包装沿链读到标记,宿主自写的函数组件包装库控件**不继承**(没标记就是 1)。

`FormField` 包库的 `Field*` 适配件时缺省跨度随适配件:输入、选择、日期、数字、开关、勾选、颜色 `1`;区间、日期时间、标签输入、省市区 `2`;多行文本、地址、勾选组、选项列表、文件、穿梭框 `full`;`FieldSegmented` 按选项文字估算。

`FieldSelect` 在表单栅格里不按选项推断跨度:异步加载的选项在加载前后会让字段跳列(栅格外的筛选 / 工具条按内容定宽,见「筛选行」)。选项文字确实长的写 `span={2}`。多选缺省 `maxTagCount="responsive"`(放不下的标签收成「+N」,控件一行高)。宿主包 `EntityPicker` 的业务选择器是自己的组件:名称长的(客户法定名称等)挂 `withFormFieldDefaultSpan(CustomerPicker, 2, { minSpan: 1 })`(弹性跨度,见上),各处不再逐个写 `span`。分段切换的选项是静态的,缺省跨度按选项文字估算,不让选项藏到横向滚动后面。标签在左时一律整行。

#### 选择器与输入预设

- 宽度只由字段跨度(栅格 `span`)决定,控件一律铺满字段:`FieldInput` 与 `FieldInputNumber`、`EntityPicker` 一样在 `Field` 里 `w-full`;搜索类选择器(客户 / 产品 / 人员)与文本框、日期、下拉一样缺省 1 列。宿主包的长名称选择器挂 `withFormFieldDefaultSpan(Picker, 2)`,否则按 `Field` 缺省 1。
- 选择器底部的「新建 X」用 `FieldSelect` 的 `createAction={{ label: "新建收货地点", onClick }}`:钉在选项列表下方,点击关下拉并回调、不选中选项,没有选项时与空态同屏。不要再写 `popupRender` / `dropdownRender`;「新建」打开的表单是宿主的(滑窗 / 对话框),不要塞进下拉里。`EntityPicker` 暂不带新建入口。
- 依赖父字段的选择器(客户 → 合同 / 地点,公司 → 客户……)传 `parentValue={父字段的值}`(`FieldSelect` 与 `EntityPicker` 通用):父值为空 → 禁用、占位「请先选择…」(`parentPlaceholder` / `labels.parentPlaceholder` 写成「请先选择客户」)、不加载;父值从有值变成另一个值 / 变空 → 清空当前值并作废进行中的加载(从空变成有值不清:编辑表单异步回填);父值有效、候选恰好一项且当前值为空 → 自动选中(多选勾上这一项);用户清空后不再自动选回。`onChange` 第三个参数 `meta.source` 区分 `"auto"`(父值联动清空 / 自动选中)与 `"user"`:选中即预填其他字段的宿主忽略 `auto`,或写 `autoSelect={false}` 关掉自动选(`EntityPicker` 此时也不主动加载,打开下拉才搜)。`load` / `options` 仍由宿主按父 id 构造,不要给表单字段加「按字段名联动」的魔法,也不要再手写「换客户清空合同」的 effect。`FieldSelect` 的选项刚换父级、新选项还没到时带 `loading`,免得旧选项被当成新父级的唯一项。
- 选项要让人看到「适合什么 / 数据怎么样」时,选项对象写 `description`(标签下方的淡色第二行)与 `meta`(右对齐附注槽,`ReactNode`,宿主渲染指标值等),不要把说明、数字拼进 `label`:`label` 是已选值框与读屏的名字,已选值框永远单行只显示它(上方单选规则不变),`description` / `meta` 只出现在下拉里。没有说明的选项照常一行;`FieldSelectOption` 类型给宿主写选项用。开了搜索且没写 `filterOption` / `optionFilterProp` 时,按标签与说明文字(字符串)过滤,含拼音 / 首字母;写了 `optionFilterProp` 或 `filterOption` 以宿主为准(要匹配说明写 `optionFilterProp={["label", "description"]}`);写了 `optionRender` 则整个选项渲染归宿主。不要用 `popupRender` 自画下拉,也不要在选项里放 `StatusBadge`(引擎 / 型号是属性,指标是数字)。
- 已选值永远显示名字,不显示取值:取值是编码 / id(账期键、港口代码、UUID)的选择框,选项加载前 `FieldSelect` 显示「加载中」、查无显示「已删除或无权限」(可编辑与只读同一套,`tags` 除外);宿主已知名字(单据快照等)时传 `valueLabel`(单选给名字,多选给 `(value) => 名字`),不要自己拼 `{ value: key, label: key }` 占位选项。
- 只读展示:由上下文锁定 / 预填的值(入口固定的客户、编辑态不可改的公司 / 编码)用 `readOnly`(`FieldSelect` / `EntityPicker` / `FieldInput`):正文色文字、无边框 / 下拉 / 箭头 / 清除,选择类显示名字不露编码,没有值显示「—」。不要用 `disabled` 表示「这个值不让改」——那会灰掉、读起来像不可用。
- 金额 / 数量 / 百分比一律 `FieldInputNumber kind="money" | "quantity" | "percent"`(类别名同 `ValueKind`):money 后缀缺省「元」(`currency="美元"` 换后缀)、2 位小数;quantity 后缀写 `unit`(千克 / 吨 / 件);都带千分位、数值右对齐,缺省 1 列。单位写后缀,不写进标签括号或下方提示;显式 `precision` / `suffix` 优先。

antd Form 的新建 / 编辑直接用 `FormSlideOver`(`@easy-enterprise/ui/antd`):表单、底栏、关闭确认、保存中锁定、顶部报错与字段报错、成功提示都在里面,宿主只写字段和 `onSubmit`;不要再各自拼 SlideOver + Form + 脏标记。

```tsx
// ✅ antd Form
<FormSlideOver open={open} onClose={onClose} mode="create" title="术语" form={form} onSubmit={save} errorCopy={copy}>
  <FormGrid>…FormField…</FormGrid>
</FormSlideOver>

// ✅ 非 antd 表单 / 特殊底栏
const guard = { when: form.isFieldsTouched() };
const { requestClose } = useGuardedClose(onClose, guard);
<SlideOver open={open} onClose={onClose} confirmClose={guard} size="2xl" title="新建合同" footer={<DialogFormActions onCancel={requestClose} … />}>
  <Form form={form}>…</Form>
</SlideOver>

// ❌ 新建跳整页 / 居中对话框里塞长表单
router.push("/contracts/new");
<Dialog title="新建合同" size="xl">…十几个字段 + 明细表…</Dialog>
```

**浮层约定(`FormSlideOver` / `FormDialog` 同一套)**:
- **底栏归库**:「取消」恒为文字按钮(ghost)、主按钮恒在最右(primary);宿主只传文案与处理函数,不自拼 `Button`、不把「取消」写成描边(`DialogFormActions` 同此)。自写底栏时也只用 `DialogFormActions`。
- **标题与主按钮动词一致**:`mode="create"`(`title` 写对象名,标题「新建术语」,主按钮「保存」)、`mode="edit"`(「编辑术语」/「保存」)、`mode="action"`(`title` 写动词「生成催款函」,标题与主按钮共用)。不用「登记 / 录入 / 确认 / 添加」另起一套主按钮;确要特殊文案才用 `submitLabel` 覆盖,标题不写成「新建催款函」却按「生成」收尾。
- **容器随内容**:≤ 3 个短字段的动作 = `FormDialog`(居中,缺省 28rem,字段多一点 `size="md"` 36rem);表单用 `FormSlideOver`,宽度按列数选 `size`:sm 28rem = 1 列、md 36rem = 2 列、lg 42rem ≈ 3 列(正文出现常规滚动条时 2 列)、xl 46rem = 3 列、2xl 60rem = 4 列(带明细表)。`FormSlideOver` 正文只有 1–2 个字段时开发期 `console.warn` 提示改用 `FormDialog`(生产构建无此检查)。
- **必填星号在标签之前**:库里自己画标签的表面(如本地账户新建)走 `FieldLabel` / `FormField`,不自己拼「标签 + *」。

### 详情滑窗:标题 → 状态 → 事实 → 当前待办 → 分节

列表行点开的详情(单据、订单跟进、往来记录)用普通 `SlideOver`(不是表单),版式固定:

1. **标题栏**:`title` 写对象(客户简称 / 单号),`description` 写一行关键状态(当前环节、停留天数);标题栏 `actions` 只放与对象本身有关的次要入口(打开详情页、复制)。
2. **事实网格**:正文第一块是 `FactGrid`(名上值下,`columns` 2–3;要名左值右用 `DescriptionList`),只放读者做决定要看的几项(合同、ERP 单号、已发 / 未发、金额),不重复标题栏里已有的。
3. **当前待办**:只在有可做的事时出现,用带动作的提示条(`InlineNotice`,按钮在条内最右、白色描边);没有可做的事不出现提示条,进度看步骤条(`Stepper size="sm"`)。主动作要随时可点时放进底栏:`footer` 写动作(靠右,与 `FormSlideOver` 提交同位),`footerStart` 放「上一条 / 下一条」或一句说明。
4. **提示自带动作**:提示自带动作写在 `action` 上(白色描边按钮,条内最右,可多个);不在提示外另起一排与提示无关的按钮,不放悬浮的小按钮;提示里不放主按钮。
5. **分节**:步骤、批次、明细用 `Section` 依次往下;批次 / 明细是行,行内动作是真按钮(`Button size="sm"`,不是文字链接)。宽表放进滑窗用 `DensityTable` / `ClientTable`,缺省横向滚动。
6. **重正文延后到入场后**:权限矩阵、大表格、图表这类重子树传 `deferBody`(或在正文里读 `useSlideOverEntered()`),不和入场动画挤在第一帧;取数在打开时就开始。动画后才做的副作用(地址栏写回)挂 `onEntered`,不要嗅探面板类名。

### 写入外部系统前的确认:ConfirmAction + 摘要

凡是手动写入外部系统(ERP 单据 / 档案、立即或排队)的动作,最后一步都是 `ConfirmAction`,让用户看清要写什么:

- `preview` 放结构化摘要:`ConfirmFacts`(单据类型、公司、客户、关键表头字段)+ `ConfirmLines`(明细:列 + 行,数值列 `numeric` 右对齐,`totals` 合计行);摘要在独立滚动区,说明、后果与按钮始终可见;有 `preview` 时对话框缺省 `lg`。
- `consequences` 写写入之后会发生什么(「写入后在 ERP 生成销售订单并审核」);`labels.confirm` 写动作本身(「写入 ERP」「确认变更」「确认关闭」),不写「确认」「生成草稿」;`tone="primary"`(不可撤销的删除才用缺省 `danger`)。
- 风险确认(如合同未回传)写在 `description` 或面板里的勾选项,不另弹一个按钮文案不符的确认框。

### 块标题只有一套:BlockHeader(Card / Section / FormSection 共用)

- 卡片标题带(`CardHeader`)、分区标题(`Section`)、表单分组标题(`FormSection`)用同一个组件 `BlockHeader`,同一规格:标题 16px semibold(`text-card-title` / `text-section-title`),可选说明在标题行**之下、发丝线之上**,右侧分 `toolbar`(常驻内联筛选 / 切换控件,在 `actions` 之前,内置 `<ControlSizeProvider size="sm">`,从不收进「⋯」)与 `actions`(动作按钮列表,放不下时收进「⋯」),发丝线 `border-hairline`。
- 分隔线规则唯一来源 `blockHeaderHasDivider(size, divider, hasBody)`:`sm` 卡片(清单、KPI 小卡)标题 14px、不画线;无正文(`empty` 行内空文案 / `hasBody={false}`)不画线;`md` / `lg` 有正文时画线。改缺省用 `divider`,不手写 `border-b`。
- 线上距(`md` / `lg`)随「行距」(`--ui-card-header-pb`),标题离自己的分隔线比离上一块更近(巡检 `block-title-gap`),不给标题带加 `pb-*`。
- 不自拼「标题 + 说明 + 线」:说明不放线下面、不用 `-mt-*` 挤;分隔线不用 `border-ink/10`。
- 标题不是 `CardHeader`(如正文里自排)时用 `CardTitleLink`;Card 之外的块标题直接用 `BlockHeader`(`part` 给 data-part 前缀)。

### 地址:UrlField / UrlText,不把长地址截掉末尾

回调 / Webhook / 入口 / OIDC / 基础地址、文档链接:可编辑用 `UrlField`(`./antd`),只读用 `UrlText`(`./primitives/url-text`)。它们只改显示、不改真实值:来源(`https://` 缺省隐去)+ 路径,放不下省略**路径中段**,最后一段(`/handover`、`/events`)始终看得见,全文在浮层 / `title` 里,读屏读完整原值。

- **地址输入框同一行不放按钮**:「发送测试」「自动发现」放进 `UrlField` 的 `actions`(控件下方一行)。
- **表格单元格不放完整原始地址**:用 `UrlText`,同一应用的地址给 `base`(只显示路径)。
- 不要用 `TruncatedText` / 列 `ellipsis` 截地址(末尾省略正好吃掉最后一段),不要用 `break-all` 把地址折成三行。

巡检:`url-truncated`(`@easy-enterprise/ui/testing/playwright`):地址输入框的值被裁(`UrlField` 里的除外)、`TruncatedText` / 表格省略格里的 `http(s)://` 被截断、`UrlText` 撑出容器、`UrlField` 显示态文字与输入框字号 / 位置不一致(聚焦会跳)。

### 车牌:一律 FieldPlate

车牌输入一律用 `FieldPlate`(`./antd`;表格单元格里不带 Field 时用 `PlateInput`),不用 `FieldInput` / `FieldAutoComplete` 自拼,不另做「省份下拉 + 号码框」两格。规则(规范写法、格式、新能源、预填、同车键)只从 `@easy-enterprise/ui/plate` 取,宿主前端不再写车牌正则;格式检查写 `FormField rules={[plateRule()]}`。

- 占 1 列(与普通输入同宽),7.5rem 窄列、表格格子(`size="sm"`)、`FieldStack`(半高)里都不加宽、不撑高。
- 候选(历史车牌)由宿主按业务给 `options`,省份常用顺序给 `frequentProvinces`。

### 卡片里不放卡片

- `Card` 嵌套在另一个 `Card` 里,开发环境会 `console.error`(双层圆角 + 双发丝线)。分组用 `Section`(或 `BlockHeader` + 分隔线),并列用 `CardGrid`。
- 浮层(`LayerBoundary`:Portal、Dialog、SlideOver)另起一层表面。从卡片里打开的浮层再放 Card,不算卡套卡。
- 不手写 `rounded + border + bg-paper + p-4` 当卡面:一律 `Card` / `CardHeader`。外层 `PanelSurface` / 画布只铺底,不再叠第二层「卡片皮肤」。选择瓷砖(主题色块这类按钮)不是卡片。巡检 `card-in-card` 在页面主区检出嵌套即失败。

### 指标卡:StatCard + StatGrid,数据范围写在标题行右侧

- KPI / 统计卡用 `StatCard`,一排用 `StatGrid`(手机 / 窄工作区恒 2 列)。卡内三个槽:标题行(28px)→ 数值(32px,紧跟标题行)→ 页脚带(28px,贴底、不随卡片拉伸)。槽间距 `--ui-gap-sm`、内边距 `--ui-card-pad`,都随「行距」,宿主不要再包一层调间距。大额金额或重量在 `StatCard` 里的配对写法:`value` 放 `<Money primary="readable" readable="title" />` / `<Quantity weight="kg" primary="readable" readable="title" />`,精确值放标题行右侧 `hint`(等宽数字,5 列 / 1280px 与 2 列 / 390px 下常规金额不截断,更长时自动省略并悬停看全文,不撑高卡片)。
- **数据范围 / 期间说明写在 `hint`**(「近 30 天」「8 条」):显示在**标题行右侧**,与标签同一行,12px 弱化色。永远单行;放不下时说明先省略(最窄 3em),悬停看全文。`hint` 只写范围 / 期间。
- **对比 / 补充文字写在 `footnote`**(「本年 ¥1.2亿 · 同比 +10.0%」「目标 20」「上月 9 份」):在页脚带里跟在涨跌 `delta`(`<Delta caption>`)之后,单行省略;`trend` 在页脚带右侧。
- **同一组等高由结构保证**:页脚带只装 `delta` / `footnote` / `trend`。同一个 `StatGrid` 里只要有一张卡有页脚内容,其余卡都留同高的空带(同一行等高、页脚对齐,数字下面不出现高低不一的空白);整组都没有页脚内容(只有数据范围说明也算没有)就都不留带。一组指标卡放同一个 `StatGrid`。带进度行(`progress`)的卡更高时,同行其它卡的页脚仍贴底对齐。
- 不要给 `StatCard` 写死高度或用 `className` 改内边距。

### 卡片里的小事实:FactGrid

- 卡片里「名上值下」的几个数字事实(开票 / 回款 / 应收 / 逾期)用 `FactGrid`:固定列数(缺省 2;3 / 4 列在手机上退回 2 列),行缝 `--ui-desc-row-gap`、列缝 `--ui-desc-col-gap`(紧凑 4 / 12、适中 6 / 16、宽松 10 / 24)。卡片的主数字放第一项 `span: "full"` + `emphasize`。
- **不要用 `StatGrid` 或手写 `grid gap-y-2` 排卡片里的事实**。分工:`StatCard` = 独立的 KPI 卡(可点、带涨跌 / 趋势);`FactGrid` = 卡片里的小事实;`DescriptionList` = 详情页的名值清单。

### 卡片间距随「行距」

`Card` / `ListRow` / `DescriptionList` / `SplitPane` / `PageHeader` / `EmptyState` 的内边距与槽间距取密度变量(数值见 `docs/DESIGN-SPEC.md` §1.8),小号档取同一变量再封顶;宿主不用 `className` 覆盖。`Card` 缺省 `overflow="clip"` 只服务贴边内容,不是横向溢出的兜底:放不下的筛选条 / 工具行由 `FilterBar` 整件换行,确需越过卡片边界的吸底条 / 弹出层用 `overflow="visible"`。

`ListRow` 的行内操作按钮一律走 `actions` 槽(位于行链接 / 行按钮之外的最右独立列,左侧 1px 发丝线分隔,同列表各行共享最宽动作列宽、按钮在列里水平居中,一律 xs 文字链接(`RowAction` 没有 `variant`),无操作行留等宽空位对齐 `trailing`,超过 2 个或窄宽收进「⋯」;`actions` 数组用 `useMemo` 记忆),**不要**把操作按钮放进 `below`(`below` 只留给整宽的行下表单、说明或附注);`trailing` 只放数值 / 状态 / 极短文字或单个紧贴值的 xs 链接。右侧首行盒高 = 标题行高,控件居中、对称外溢,单行行高不变,并排两列的分隔线对齐;不要为此给行或按钮写 `className` 压高度。把关:巡检 `list-row-height`(同一列表的单行行必须等高)。

### 设置页 = 左说明右内容(SettingsPageTemplate + SettingsGroup)

- 设置类页面(应用设置、个人偏好、规则配置)用 `SettingsPageTemplate`,分组用 `SettingsGroup`。`SettingsGroup` 只在**自身** ≥ 47rem 时两栏:标题 `minmax(12rem,1fr)`,内容 `minmax(33rem,2fr)`;更窄上下排。这样设置卡里的 FormGrid / ToggleGrid 始终走轨道,不会掉到手机单列。
- **页面占满工作区**(0.70):`SettingsPageTemplate` / `FormPageTemplate` / `EnterpriseSettingsPageFrame` 缺省满宽、左对齐,页头、卡片、吸底条同一左右边。可读行宽交给等宽列表单栅格与内容块(长段说明自己限 `max-w-prose`),**不限整页、不限卡片盒**。不要自己加 `max-w-*` / `mx-auto`。
- 模板导航从 `ws-xl` 起显示,分组导航 16rem。整页保存栏放模板的 `footer` 槽(与页头同宽),不放进 `children`(有导航时只占右栏,成了半截浮条)。
- 显式窄档(`maxWidth="md" | "lg"`、`FormPageTemplate width="sm" | "md" | "lg"`、框架 `width="readable"`)只给确有理由的页,同时写 `narrowReason`;否则巡检 `page-width` 报。`constrain="body"` 是窄档下「页头满宽、只限正文」的写法,表单页的提交栏仍满宽、按钮收在表单栏右缘。
- 巡检 `page-width`(≥ 1024)量顶层盒占满工作区、显式窄档、页级吸底条与页头同宽、最外层卡片 / 分区盒(不在多栏里)右边到页头右边;取代 `settings-width`。
- 卡片只包控件,**不再把分组标题当卡头**去撑一张只有一两行控件的宽卡;组标题写在左栏 `title`,解释写在 `description`。
- 保存:整页一个 `SaveBar`(吸底),不在每个分组 / 卡片里放「保存」(巡检 `page-save-buttons`)。
- 单独成页的设置面(账号安全等)同样用 `SettingsGroup` + `Card`;没有分组结构的一张卡直接用 `Card`。

`WorkbenchTemplate` 主区 / 侧区 2:1 从 `ws-lg`(44rem)起并排。

把关:`easy-ui/no-adhoc-card`、`easy-ui/page-header-slots`、`easy-ui/no-lonely-card-filter`、`easy-ui/no-adhoc-form-spacing`;新建方式评审。巡检 `card-in-card`、`page-width`。

## 8. 表格:DataTable / ClientTable + 列预设

列表用 `DataTable`(服务端分页 / 排序)或 `ClientTable`(本地数据);只需要 antd `Table` 本身(自带分页、展开、自定义 `components`)时用 `DensityTable`(行高跟随密度偏好、`.eui-table` 底色、`currentRowKey` 当前行),不要直接用 antd `Table`,也不要写 `!important` 的行底色。日期、金额、数量、数值(整数 / 小数 / 百分比)、指标(数值 + 细条 + 样本)、状态、人员、操作列用 `dateColumn` / `moneyColumn` / `quantityColumn` / `numericColumn` / `metricColumn` / `statusColumn` / `personColumn` / `actionsColumn`:对齐、宽度、格式、手机卡片都由预设统一。

- 操作列用 `actionsColumn`(整块居中、钉右、`[data-part="row-actions"]` 恒为 `inline-flex flex-nowrap` 永不折行);**各行动作按列对齐**:从右数同一位置的动作落在同一列,只有一个动作的行落在最右一列,列宽由库按本页最宽的动作量,宿主不用声明列位、不要自己补占位;三个动作都要直接看到时写 `maxInline: 3`(缺省 2,其余进「⋯」);行内操作一律经 `actionsColumn(col, { items })` / `actions.items`(表格,没有宿主 `render`)或 `ListRow actions`(列表),不要放进 `below`;删除写 `danger: true`(`ghost-danger`);无动作时的说明写 `note`。列宽默认按本页渲染出的操作格自动实测(`max(下限, 实测内容 + 格边距)`;用户拖过别的列后操作列仍按实测定宽,不沿用拖动时记下的宽;只对桌面表格,手机卡片的操作区不实测、允许换行),`COLUMN_WIDTH.actions` 与数字 `width` 均为**下限(floor)** 而非上限(显式 `maxWidth` 才封顶)—— **不要**为了挤宽度手写小于内容宽度的 `maxWidth` 或硬裁按钮;靠钉右阴影与数据列分隔,不手画竖线。
- `moneyColumn` / `Money` 的 0 显示 0(如 `0.00`);`null` / 无法解析才是「—」。只要空值占位时传 `zero="fallback"`。需要万 / 亿或吨 / 万吨作为主显示时传 `primary="readable"` + `readable="below" | "inline" | "title"`(表格列支持 `totalPrimary` 单独覆盖合计行),不要手写 `toFixed` / `Intl.NumberFormat` 拼万 / 亿 / 吨。
- 不要给表头加竖刻度(antd `headerSplitColor` 已关列分隔,表身也无竖线),不要手写列间竖线或给 `th::before` 打补丁。
- **合计**:列表的合计只有两个来源——服务端分页表(`DataTable`)读响应里的 `totals`(与 `total` 同一份筛选结果,不是当前页);内存表(`ClientTable`)对写了 `aggregate: "sum"` 的列精确求和。不要手写 `Table.Summary`。金额 / 数量预设不默认求和(单价列也用同一个预设)。多币种列逐币种显示(`¥1,234.00 · $56.00`),从不跨币种相加。第一个没有合计的数据列写「合计」。宿主传的 `summary` 只在桌面生效;手机上合计是列表后面的一张「合计」卡。
- **表头筛选缺省多选**:`filterColumn` 缺省多选;只有互斥范围(父类已含子类的树、已审 / 未审这类开关、单值 id 参数)才写 `multiple: false`。有分面时选项取 `facetOptions(page.facets, key)`,否则用固定选项;高基数实体用 `searchColumn({ suggest })`:候选取本表数据,可多选、分层、计数,可省 `param`。
- **检索在表头,服务端分页的小表也一样**:滑窗 / 弹层里经受控 `pagination` 服务端分页、没有 `TableQuery` 的表用 `controlledSearchColumn(column, { param, value, onSearch })`,不要在表格上方另摆 `SearchInput`;这类表同时写 `density="compact"`(§14)。

- **表头与单元格不截断**:列预设、表头装饰器(`searchColumn` / `filterColumn` / `sortColumn` / `dateRangeColumn` / `entityColumn`)与表格缺省列宽自动取 `max(预设或显式 width, headerMinWidthOf(column))`,表头绝不截断、图标不压字;只有用户手拖 `resizable` 列变窄(`data-header-resized="true"`)才单行省略并出 `title`。标题是函数组件时给列 `headerText`。表体单元格统一 `overflow: hidden; text-overflow: ellipsis`,悬浮全文只在真被截断时出现;动作条(`[data-part="row-actions"]`)与控件组的格不裁剪,列宽不够由巡检报出。
- **列宽拖动与列状态跟账号走**:宿主在外壳上挂一次 `TableColumnDefaultsProvider`(从轻入口 `./table/column-defaults` 引入,不要从 `./table` 桶引入)打开全应用拖宽(`resizable`),列状态(顺序 / 隐藏 / 列宽)存进账号偏好(`store`,同步读缓存、后台写服务端;`scope` 给没写 `columnStorageKey` 的表自动键 `${scope}|${testId}`)。表格不再逐列写 `resizable`,也不要自己拿 localStorage 存列宽;几何要对齐的表(左右并排、按行对齐的两张表)写 `resizableColumns={false}`。没有列设置按钮的表靠双击拖柄恢复该列缺省宽度,有按钮的用「恢复默认」。
- **窄容器里的表格横向滚动**:`DataTable` / `ClientTable` / `DensityTable` 缺省 `scroll.x = "max-content"`,放在卡片、半幅栏、滑窗里放不下时横向滚动(两侧滚动渐隐),列不被压窄、不撑出卡片。不要给窄于内容的数字 `scroll.x` 把列挤成一两个字一行;`withEllipsis` 列至少保留 `min(列宽, 4em)`。
- **表格边距不可覆盖;密集矩阵用 `cellPaddingInline`**:首 / 末数据列外侧是表格边距(`--eui-table-edge`,常规 16、紧凑 12),让首列文字与筛选条、卡片网格对齐。日历格、按天统计这类矩阵要收窄格子时,给表格 `cellPaddingInline={2}`(四张表格同名,只改中间格,边距保留);**不要**在列的 `onCell` / `onHeaderCell` 里返回 `style: { paddingInline }` 等水平内边距 —— 内联样式压过边距,首列贴到卡片边框(门禁 `easy-ui/no-cell-padding-style`,巡检 `list-flush-cell-inset`)。
- **分割线用表格属性,不手写 border**(0.87):日历式矩阵按周分隔用 `rowDivider={(row) => row.weekday === 1}`(返回 true 的行**上方**一条加粗行线,第一行忽略);列组 / 汇总列之间用列选项 `divider: "start" | "end"`(表头、表体、自动合计行贯通;列组上写 = 组表头 + 首 / 末叶子)。线是 2px、比行线深一档的中性灰(`--eui-table-divider-width` / `--eui-table-divider-color`,缺省 `--hairline-strong`),不改行高列宽、不动表格边距,悬停 / 选中底色不盖住它。只给真正的分组边界用(周、列组),不要每行每列都画;**不要**在 `onCell` / `onHeaderCell` / `rowClassName` 里写 `border*` 或 `box-shadow` 自己画线。宿主自写 `Table.Summary.Cell` 时用 `columnDividerClassName(side)` 对齐竖线。列数组标成 `TableColumns<Row>`(含列组,`@easy-enterprise/ui/table/columns`),不要自造列组类型或 `as unknown as ColumnsType` 绕开。手机卡片不显示分割线。
- **两行单元格用 `StackedCell`**:「名称 + 单号 · 说明」这类一格两行,用 `StackedCell primary secondary`:次行不参与列宽,放不下单行省略、悬停看全文;不要手写 `flex-col` + `truncate`(`truncate` 不能阻止长次行把列撑宽)。
- **格子里可点的名称用行内链接**:页面名、姓名、单号这类点开明细的名称写 `<Button variant="link" inline size="xs">`(放进 `StackedCell primary` 也一样):无内边距,文字贴盒边,与列头和次行天然左对齐;悬停只加下划线,焦点环内缩,在省略格子里不被裁;高度同尺寸档,行高不变。**不要**给按钮写负外边距(`-ml-2` 等)去对齐文字 —— 按钮伸出省略格子,悬停底色与焦点环被裁(巡检 `table-cell-clipped-control`,门禁 `easy-ui/no-button-negative-margin`)。操作列里的「查看 / 编辑」仍用普通 `link`(有内边距,与同排按钮成组)。
- **可展开行缺省点行即展开并自带展开动效**:`DataTable` / `ClientTable` / `DataTableShell` / `DensityTable` / `TableCards` 直接传 `expandable`(不再需要额外钩子),用户切换展开 / 收起时表格自动平滑过渡(行立即进出 DOM、遵循 `MotionPolicy` 与减少动态,`virtual` 与打印关闭);在没有别的行动作(`rowHref` / `onRowActivate` / 宿主 `onRow.onClick`)时,未显式传 `expandable.toggleOnRowClick` 即缺省开启点行切换(含仅含 `children`、未传 `expandable` 的树形表),不可展开的行不带手形指针;行内控件、拖选文字与嵌套表格不触发;需要关闭时显式写 `expandable={{ toggleOnRowClick: false }}`。
- **状态 / 标签列按内容定宽**:只放短徽标的列不要用通用的 `COLUMN_WIDTH.status`(104)留空白。知道全部文案时 `statusColumn(col, { pick, map, width: "fit" })`;自己写 `render` 的列用 `tagColumnWidth(labels)`;不知道文案但确定不超过 3 个汉字时用 `COLUMN_WIDTH.tag`(72)。手写 `width` 的列配 `withFittedHeaderWidth`。

```tsx
// ✅
const columns = [
  { title: "客户", dataIndex: "name" },
  moneyColumn({ title: "合同额", dataIndex: "amount" }, { pick: (row) => row.amount, currency: "CNY" }),
  statusColumn({ title: "状态", dataIndex: "status" }, { pick: (row) => row.status, map: ORDER_STATUS }), // ORDER_STATUS = defineStatusMap({...})
  actionsColumn({ render: () => <Button variant="link" size="xs">查看</Button> }),
];
// ✅ 名称点开明细:行内链接,文字与列头对齐
{ title: "页面", key: "path", render: (_v, row) => <StackedCell primary={<Button variant="link" inline size="xs" onClick={() => open(row)}>{row.name}</Button>} secondary={row.path} /> }

// ❌ 负外边距把链接拉回列头对齐:按钮伸出省略格子 8px,悬停底色 / 焦点环被裁
<Button variant="link" size="xs" className="-ml-2">{row.name}</Button>

// ❌ 自己 render 格式化、右对齐、塞徽标
{ title: "合同额", dataIndex: "amount", align: "right", render: (v) => <Badge>{"¥" + v.toFixed(2)}</Badge> }
```

把关:`easy-ui/no-badge-in-numeric-column`、`easy-ui/no-cell-padding-style`、`easy-ui/no-raw-format`、`easy-ui/no-button-negative-margin`;doctor `suggest-table-catalog`;巡检 `table-header-truncated`、`table-cell-overflow`、`table-cell-clipped-control`、`list-flush-cell-inset`。

### 详情清单:DescriptionList 缺省横排

- 详情页基本信息、审批摘要用 `DescriptionList`(缺省 `layout="horizontal"`):清单自身 ≥ 21rem 起名左值右;两列只从 44rem 起切(每列 ≥ 8rem 标签 + 12rem 值)。名列宽在清单或任一祖先上设 `--description-label-width`(缺省 8rem,常量 `DESCRIPTION_LABEL_WIDTH`)。
- KPI / 营销小卡才用 `layout="grid"`(名上值下)。页头事实行(`PageHeader facts`)用 `inline`:放进 `facts` 即缺省 `inline` + `sm`,名与值同为 13px 常规字重(名 `ink-soft`、值 `ink`),不要再写 `layout` / `size`,显式写别的 `layout` 会被 `easy-ui/page-header-slots` 与对齐审计 `page-header-facts` 挡下;名列随最长标签用 `pairs`;规格表 `variant="bordered"`。不要自拼 `<dl>` / 两列表格。

### 进度清单:ProgressList 轨道有上限

- 多阶段进度用 `ProgressList`:`size="md"`(缺省)轨道 6px(`ProgressBar size="md"`),轨道列 `minmax(8rem, 24rem)`,宽页不拉成发丝。`size="sm"` 轨道 2px,给侧栏 / 表格展开行。不要手写一排 4px 细条铺满整页。

### 指标比较:MetricValue / metricColumn

- 同一指标在多个对象间比较(模型正确率、完成率、重大错误率、达标率)用 `metricColumn`(表格)或 `MetricValue`(卡片 / 选项旁):数字 + 可选 2px 细条 + 样本量 `n` 与日期。普通数值仍用 `numericColumn`;不要在 `render` 里手拼 `ProgressBar` 和徽标。
- **`sense` 必写对**:越低越好的指标(重大错误率、延迟)传 `sense="lower"`;缺省 `higher`。`sense` 决定 `thresholds`(`good` / `bad` 界线)往哪个方向算好坏,显式传入时读屏会念出「越高 / 越低越好」。不传 `thresholds` 时细条是中性色,只有 `best` 为 evergreen。
- 色调永远是第二通道:数字始终可见且等宽、右对齐,条长表达大小,不要只给数字上色。条是装饰(`aria-hidden`),细条只在 percent(满值 1)或给了 `bar.max` 时出现。条的轨道定长(缺省 4rem,`--easy-metric-bar-width` 统一调整),不随数字宽度伸缩:同一张表里所有条一样长、端点对齐;同一指标在同表里用同一满值,放大刻度要在表头或口径行写明。
- `best` / `current` 是强调态,不是徽标:最优 = 数字加粗 + evergreen 条 + 勾(`Icon glyph="check"`);当前选用 = 数字前实心点。数值列里不放 `Badge` / `StatusBadge`(`easy-ui/no-badge-in-numeric-column` 同样检查 `metricColumn`),也不要把「最优」「当前」做成独立一列的标签。
- 样本量 / 日期 / 来源:缺省 `meta="hover"`(`HoverCard`,聚焦与触屏可开,读屏经 `aria-describedby` 念一次);需要一眼看到时 `meta="caption"`(数字下方多一行)。hover 只在有样本 / 日期 / 来源时才给单元格一个 Tab 停靠:多指标的对照表只在主指标列传 `sample` / `asOf`(或整表用 `caption`),其余列不传,不要每格一个 Tab 停靠。放进 `FieldSelect` 的选项 `meta` 时不要传样本 / 日期 / 来源(或用 `caption`):选项是 listbox 项,里面不能再有可聚焦触发点和浮层。缺失值显示「—」,排序时空值始终排最后;服务端排序的表用 `sortColumn`(会覆盖 `sorter`)或 `sortable: false`。

### 口径行:SourceLine

- 表格 / 图表 / 指标的口径、样本、日期、来源写 `SourceLine`(`口径：200 条样本 · 2026-01-15 · v1`),放 `CardFooter` 或 `ChartCard.footer`。caption 字号、淡色、自动换行不截断;可带一个「查看口径」链接(`href` / `onLinkClick`)。没有内容时不渲染。
- 不用页头的 `DataAsOf`(那是页面数据时间),不自拼 `text-caption text-ink-soft` 的 `<p>`,不为放口径造一个假图表。

### 侧栏窄轨 64px

- 桌面侧栏收起是 64px 图标轨(`SIDEBAR_RAIL_WIDTH`),不是 44px。下钻箭头用 `Icon glyph="chevronRight"`,不要写「>」。窥视浮层贴在轨右侧(`left-[var(--easy-sidebar-w)]`),随轨宽走。

## 9. 文案:简洁、专业、全角标点、不冗余

- 中文界面用全角标点(,。:;「」()),不要中英文标点混用;数字与单位不加多余空格。
- 按钮写动词短语(「保存」「提交审批」),标题写名词,不写「请…」「点击这里」。
- 不加重复信息:标签叫「客户名称」,占位符不要再写「请输入客户名称」;页头已有标题,卡片不再复述。
- 一句话能说清就不写两句;提示说原因与下一步,不道歉、不感叹号。
- 日期、金额、数字用库的格式化(`@easy-enterprise/ui/format`),不用 `toFixed` / `toLocaleString` 手拼。

把关:`easy-ui/no-raw-format`、`easy-ui/no-hardcoded-locale-path`;其余评审。

## 10. 颜色只用 token

文字、背景、边框只用主题 token:`bg-paper`、`bg-paper-deep`、`bg-paper-subtle`、`text-ink`、`text-ink-soft`、`text-ink-faint`、`border-hairline`、`bg-action` / `text-on-action`、`text-signal`(异常)等。**不要**写十六进制(`#1677ff`)、`rgb()`、Tailwind 调色板(`bg-blue-500`、`text-gray-400`)。换主题、暗色、高对比度时,只有 token 会跟着变。

- **反馈语气的图标 / 色条走 `FEEDBACK_ICON_ON_PAPER`(白卡上,图形 ≥ 3:1)或 `FEEDBACK_INK_ON_SOFT`(实色浅底上,同文字 ≥ 4.5:1)**(`src/primitives/feedback-tone.ts`)。警告填充 `--status-pending` 对白底只有 2.46:1,不能当图标 / 色条颜色,用 `--status-pending-ink`。
- 状态标记一律用库 `Icon`(`checkCircle` / `alertCircle` / `alertTriangle` / `info` …),不要用 ASCII「OK / ! / △ / I」或 `>` 当图标。
- `--status-draft` 只做圆点 / 轨道(非文字,≥ 3:1),从不承载文字;草稿文字用 `text-ink-faint`。
- 深色模式卡片(`--paper` #202227)对画布(`--paper-deep` #0D0E10)≥ 1.2:1,卡片另有一档极弱纯黑投影;不要在深色下再给卡片自加边框 / 阴影。

```tsx
// ✅
<span className="text-ink-soft">更新于昨天</span>
<div className="bg-paper border border-hairline">…</div>

// ❌
<span style={{ color: "#999" }}>更新于昨天</span>
<div className="bg-white border-gray-200 text-gray-400">…</div>
```

类名也必须**存在**:拼错的 token(`bg-papper`、`border-hairlin`)、不存在的库类(`ui-stack-xl`、`eui-tabel`)、拼错的 Tailwind 工具类(`justify-betwen`)在运行时没有任何样式,也不会报错 —— 写完对着 `docs/DESIGN-SPEC.md` 的令牌表核一遍名字,lint 会替你兜底。行距档是 `ui-stack` / `ui-stack-sm` / `ui-stack-md` / `ui-stack-lg`(`md` 等于缺省的 `ui-stack`)。

把关:`easy-ui/no-unknown-class`(类名是否存在:`ui-*` / `eui-*` 库类、`@theme` 颜色、拼错的工具类;宿主有自己的 `@theme` 时给规则配 `css` 选项,见 `docs/GATES.md`)。用调色板或十六进制是否违规仍靠评审与主题变化后的目检。对比度:`src/appearance/contrast.test.ts`「反馈图标 / 提示条 / 草稿点 / 深色层级」。

## 11. 数据加载:useAsyncData,并透传 signal

读数据用 `useAsyncData`(缓存、竞态、轮询、刷新态都已处理),不要 `useEffect + fetch + useState`。加载函数的 `signal` 必须传给请求,切页 / 卸载时才能取消在途请求。写操作之后用 `invalidateAsyncData` 失效。刷新时保留旧内容靠 `KeepPreviousFrame`(变淡 + 拦截),不要手写「半透明遮罩 + 转圈」盖在旧内容上。

```tsx
// ✅
const orders = useAsyncData((signal) => api.listOrders({ page }, { signal }), true, { key: `/orders/${page}` });

// ❌
useEffect(() => { fetch("/api/orders").then((r) => r.json()).then(setOrders); }, [page]);
```

把关:`easy-ui/require-loader-signal`、`easy-ui/no-hand-rolled-stale-overlay`;doctor `suggest-loader-signal`、`suggest-async-data-fork`。

## 12. 测试定位:testId

可交互元素用 EasyUI 组件的 `testId` 属性(渲染为 `data-test-id`,`Checkbox` / `Switch` 也一样),不要依赖文案、class 或层级选择器;原生元素才直接写 `data-test-id`。命名 `页面-区域-动作`,如 `orders-filter-reset`。库内组件不写死任何 test id:不传 `testId` 就整组不出 `data-test-id`;子部件一律 `${testId}-<部件>`(如 `DialogFormActions` 的 `-cancel` / `-submit`)。

站内链接用库的 `RouterLink`(`@easy-enterprise/ui/router`),`testId` 才会落到 `data-test-id`;`next/link` 与宿主自己的 Link 把属性原样交给 DOM,`testId` 到了那里只是无效属性、e2e 找不到锚点,用它们时直接写 `data-test-id`(Next 宿主的接线见 `docs/NEXT.md`)。库的 antd 字段适配件(`FieldInput` / `FieldSelect` / `FieldDatePicker` 等)同样接受 `testId`;`FieldRangePicker` 的两个输入框是 `${testId}-start` / `${testId}-end`。

```tsx
// ✅
<Button testId="orders-filter-reset" variant="outline">重置</Button>

// ❌
<Button className="reset-btn" data-testid="reset">重置</Button>
```

把关:`easy-ui/require-data-test-id`;doctor `suggest-test-id-props`。

## 13. 点击面:整张可点用库的两种方式,不手写拉伸层

一张卡 / 一行整体可点时,点击面由组件给出,不要自己写 `after:absolute after:inset-0`、外包 `<a>`、`focus-within:ring`(鼠标点完会留一圈环)。按「里面有没有独立操作」选:

| 情形 | 用 | 原理 |
| --- | --- | --- |
| 指标卡、列表行,里面**没有**其他链接 / 按钮 | `StatCard href / onClick`、`ListRow href / onClick` | 整块包成一个链接 / 按钮 |
| 卡片整体可点,里面**还有**独立操作(开始、版本、收藏、复制) | `Card href / onClick` | 标题是拉伸链接(`::after` 铺满卡片),`CardHeader toolbar / actions` 与 `CardFooter` 自动叠在上面，其中的链接 / 按钮可点、纯文字点穿到卡片;放在正文里的操作包 `CardAction` |

- 标题不是 `CardHeader` 时,把标题文字放进 `CardTitleLink`(外面按需包 `h3`);一张卡只有一个。
- 键盘焦点环画在卡片外圈,只在 Tab 到标题时出现;鼠标点击不留环。内部操作各自是独立的 Tab 停靠点。
- `Card interactive` 只是悬停上浮,不让卡片可点;可点的卡片可以同时加 `interactive`。
- 不要把 `Card` 包进 `<a>`,也不要给带内部操作的 `StatCard` / `ListRow` 加 `href`(会出现 `<a>` 套 `<a>`)。

```tsx
// ✅ 整张可点且里面有独立操作
<Card href={`/rules/${rule.id}`} interactive>
  <CardHeader title={rule.name} titleAs="h3" actions={[{ key: "copy", label: "复制", onSelect: copy }]} />
  <CardBody>{rule.summary}</CardBody>
</Card>

// ❌
<RouterLink href={`/rules/${rule.id}`}><Card interactive>…</Card></RouterLink>
```

把关:评审。

## 14. 字号只用字号档

字号档、令牌与用途见 `docs/DESIGN-SPEC.md` §1.5:页标题 `text-page-title`、区块标题 `text-section-title`、卡片标题 `text-card-title`、正文 `text-body`、字段标签 `text-label`、说明 `text-caption`。`text-body-plus`(16/24)只给 lg 控件与 lg 列表标题,密排 UI 用 `text-body`;`text-micro` 由库给半高控件与 `FieldStack` 行使用,宿主不直接用。

- 不写 Tailwind 内置字号 `text-xs` / `text-sm` / `text-base` / `text-lg` / `text-xl`(不在档内、行高不成对);库内由 `typography.behavior.test.tsx` 全 src 扫描拦截,宿主由 `easy-ui/no-arbitrary-type-spacing`(任意像素)+ 评审拦截。
- 对话框 / 抽屉标题是 16px,低于页面 h1;不要把 `text-page-title` 用在浮层里。
- 文字输入 / 选择控件的字号只有一条规则,原生与 antd 相同:细指针下按尺寸档,2xs 12、sm / md 14(`text-body`)、lg 16(`text-body-plus`);粗指针(触屏)下一律 16px(防 iOS 聚焦放大,theme.css 统一写)。所以同一行(筛选行、并进「筛选」折叠区的列筛选)原生下拉与 antd 选择器 / 日期框永远同字号。EasyUI 原生字段自带字号,不要再在外层盒上写字号去「喂」输入框;宿主手写的裸 `<input>` / `<select>` 仍继承容器字号,要同档就用 `Input` / `Select` 或加 `data-size`。对齐巡检 `control-font-size`:同档控件字号不一致即报,粗指针下另报低于 16px 的文字控件。
- 表格缺省密度 = `comfortable`(antd `middle`),`compact`(small)只给用户偏好、弹层、嵌套表;不要在页面上写死 `size="small"`。
- 骨架(`Skeleton`)的文字条高度 / 间距跟正文档(14 / 22)走,不要给骨架行手写 `h-*` 去对齐文本。

## 15. 浮层层级只有一套(LAYER_Z)

z 只取 `LAYER_Z` / `LAYER_Z_CLASS`:modal 1000(含 antd Modal / Drawer)、fieldTip 1040、popover 1050、tour 1070、toast 1100;页面内 < 1000。同档后开的在上,antd `Modal` / `Drawer` 须 `destroyOnHidden`。GuideTour 点目标或遇模态层即结束,「点这里」后还有步骤的拆成两段。把关:`require-antd-modal-destroy`。

## 16. 展开收起与动效:Disclosure / ExpandableList / CollapseReveal / ConditionalReveal

- **局部展开 / 收起**:用 `Disclosure`(`@easy-enterprise/ui/primitives/disclosure`,自带旋转箭头、`CollapseReveal` 动画、受控 / 非受控、`summary` / `extra` / `trailing`、`keepMounted`、尺寸档与 `aria-expanded` / `aria-controls`);自定义触发器用无头 `useDisclosure` + `CollapseReveal`。不要手写 `aria-expanded={open}` + `{open && …}` 或原生 `<details>`。
- **「查看全部 / 收起」截断列表**:用 `ExpandableList`(`@easy-enterprise/ui/primitives/expandable-list`,前 `limit` 项常显、其余放进 `CollapseReveal` 尾部并附标准「查看全部 N 项 / 收起」控制);原生 `<table>` 尾部用 `useExpandableList` + `useExpandableTableTail` + `ExpandableListToggle`。分页加载的列表将 `items` + `renderItem` 交给 `LoadMore`(或 `AppendedList`),全部行按给定顺序扁平渲染,新追加的 key 行自动播一次 `Reveal` / 错峰入场。
- **关闭模式与条件表单段**:
  - 展示型折叠内容用 `CollapseReveal`(默认 `closing="content"`):退场期间保留最后一次打开的 React 子树(`inert` + `aria-hidden`,宿主传 `null` 也保留),播完卸载;退场途中重新打开从当前高度无缝继续、不重挂载。需要隐藏时保留内部状态或字段仍随表单提交才传 `keepMounted`。
  - 按值显隐的**条件表单段**用 `ConditionalReveal`(即 `<CollapseReveal closing="space" />`):关闭瞬间立即卸载子节点(隐藏的 `FormField` 既不参与校验也不随表单提交),仅将释放的高度平滑收起到 0。
- **动效时长与过渡属性**:时长只取 `--duration-*` token(`duration-[var(--duration-fast|base|page)]`)或库原语,不手写 `duration-150` / `duration-200` / `duration-300` 或 `transition-all`。

把关:`easy-ui/no-raw-disclosure`、`easy-ui/no-raw-motion-duration`、`easy-ui/no-layout-animation`、`easy-ui/no-direct-motion-import`。

## 规则与检查对照

| 规则 | lint(`easy-ui/…`) | doctor `--suggest` | 几何巡检(`@easy-enterprise/ui/testing/playwright`) |
| --- | --- | --- | --- |
| 1 说明用 `help` | `field-help-text` | — | `field-label-truncated`、`field-label-unit`、`field-start-control` |
| 2 间距来自库 | `no-adhoc-form-spacing`、`no-arbitrary-type-spacing`、`no-direct-antd-form`;`tokens.test.ts`「DENSITY_SCALE 三档 = theme.css」 | `suggest-adhoc-spacing` | `form-grid-lines`、`field-row-align`、`repeatable-row-align`、`section-title-redundant`、`field-control-top`、`field-action-gap`、`block-title-gap` |
| 3 徽标 | `badge-usage`、`no-badge-in-numeric-column`、`page-header-slots` | `suggest-badge-usage` | `badge-row-height` |
| 4 按钮 | 评审 | — | `page-save-buttons`、`button-icon-size` |
| 5 选中态 | 评审 | — | `toggle-list-wide` |
| 6 空状态 | 评审 | — | — |
| 7 页面结构 | `no-adhoc-card`、`page-header-slots`、`no-lonely-card-filter` | — | `card-in-card`、`card-stack-gap`、`page-width`、`header-content-gap`、`page-header-facts`、`surface-coherence`;地址 `url-truncated` |
| 8 表格 | `no-badge-in-numeric-column`、`no-cell-padding-style`、`no-raw-format`、`no-button-negative-margin` | `suggest-table-catalog` | `list-flush-edge`、`list-flush-cell-inset`、`list-flush-body-text`、`list-filter-left`、`list-views-edge`、`table-header-truncated`、`table-cell-overflow`、`table-cell-clipped-control` |
| 9 文案 | `no-raw-format`、`no-hardcoded-locale-path` | — | `field-label-unit` |
| 10 颜色 / 类名存在 | `no-unknown-class`(类名是否存在);用色是否合规评审;`contrast.test.ts`「反馈图标 / 提示条 / 草稿点 / 深色层级」 | — | — |
| 11 数据加载 | `require-loader-signal`、`no-hand-rolled-stale-overlay` | `suggest-loader-signal`、`suggest-async-data-fork` | — |
| 12 testId | `require-data-test-id` | `suggest-test-id-props` | — |
| 13 点击面 | 评审 | — | — |
| 14 字号只用字号档 | `typography.behavior.test.tsx`「src 里不写 Tailwind 内置字号」;`no-arbitrary-type-spacing` | — | — |
| 15 浮层层级 | `require-antd-modal-destroy` | — | — |
| 16 展开收起与动效 | `no-raw-disclosure`、`no-raw-motion-duration`、`no-layout-animation`、`no-direct-motion-import` | — | — |

几何巡检由宿主 Playwright 调 `collectAlignmentViolations` 跑(视口矩阵 `ALIGNMENT_VIEWPORTS`),违规直接判失败;全部规则的定义、改法与豁免见 `docs/testing.md`。表格相关的三条:

- `table-header-truncated`:可见表头 `th`(豁免用户手拖变窄的 `data-header-resized="true"`)标题不得截断,且不得与同格排序 / 筛选 / 检索 / 提示图标盒重叠。
- `table-cell-overflow`:可见表体单元格 `td` 内容不得越过单元格右缘且未裁剪(`overflow: hidden/clip`);冻结列边缘格量子节点盒,不算 `::after` 阴影。
- `table-cell-clipped-control`:表体单元格里的控件(按钮 / 开关 / 勾选框 / 输入框;文字链接不算)不得伸出单元格内容盒并被 `<td>` 或其间祖先裁掉。改法:加宽列或把行内按钮收进「⋯」。

多列栅格里的 `description` 同行对齐由 `field-row-align` 兜底,改用 `help` + 短 `hint`。

## 例外

确有必要绕开某条 lint 时,单点写 `// eslint-disable-next-line easy-ui/<规则> -- <理由>`,**理由必填**;不要整文件关闭。库缺少某个能力时,向 EasyUI 提需求(要一个 prop / slot),不要在宿主里复制组件或手写样式。

几何巡检的个例豁免写在违规元素或祖先上:`data-align-ignore="<规则名>"`(空格分隔多条,`*` 全部),只用于有意为之的版式,并在旁边注释理由;设置页确需更宽用 `collectAlignmentViolations(page, { settingsMaxRem })`,不要豁免。
