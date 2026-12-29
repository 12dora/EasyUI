// EasyUI 的 eslint 插件(命名空间 `easy-ui`):对齐、动效、格式化 / 语言路径、表格、测试约定、数据加载、刷新遮罩、演示隔离与页头类坏味道,由共享片段
// eslint.smells.config.mjs 注册并开启,easyui-check-smells 按基线棘轮计数。
//
// 只针对宿主代码 —— EasyUI 的原语本来就要构造表面、定义排版、封装动画库,本仓
// eslint.config.mjs 在 src/** 上把这些规则全部关掉。
import { readFileSync } from "node:fs";

import { noBadgeInNumericColumn } from "./no-badge-in-numeric-column.mjs";
import { rowActionEmphasis } from "./row-action-emphasis.mjs";
import { noButtonNegativeMargin } from "./no-button-negative-margin.mjs";
import { noCellPaddingStyle } from "./no-cell-padding-style.mjs";
import { noHandBuiltActionsColumn } from "./no-hand-built-actions-column.mjs";
import { noAdhocCard } from "./no-adhoc-card.mjs";
import { demoImportGuard } from "./demo-import-guard.mjs";
import { noContainerKeyRemount } from "./no-container-key-remount.mjs";
import { noDirectMotionImport } from "./no-direct-motion-import.mjs";
import { noHandRolledStaleOverlay } from "./no-hand-rolled-stale-overlay.mjs";
import { noHardcodedLocalePath } from "./no-hardcoded-locale-path.mjs";
import { noLayoutAnimation } from "./no-layout-animation.mjs";
import { noRawDisclosure } from "./no-raw-disclosure.mjs";
import { noRawMotionDuration } from "./no-raw-motion-duration.mjs";
import { noArbitraryTypeSpacing } from "./no-arbitrary-type-spacing.mjs";
import { noRawFormat } from "./no-raw-format.mjs";
import { pageHeaderSlots } from "./page-header-slots.mjs";
import { requireDataTestId } from "./require-data-test-id.mjs";
import { requireLoaderSignal } from "./require-loader-signal.mjs";
import { badgeUsage } from "./badge-usage.mjs";
import { fieldHelpText } from "./field-help-text.mjs";
import { noAdhocFormSpacing } from "./no-adhoc-form-spacing.mjs";
import { noLonelyCardFilter } from "./no-lonely-card-filter.mjs";
import { noUnknownClass } from "./no-unknown-class.mjs";
import { requireAntdModalDestroy } from "./require-antd-modal-destroy.mjs";
import { noDirectAntdForm } from "./no-direct-antd-form.mjs";

/** 插件在 flat config `plugins` 里的键,规则全名 = `${PLUGIN_NAME}/<规则>`。 */
export const PLUGIN_NAME = "easy-ui";

export const ALIGNMENT_RULES = [`${PLUGIN_NAME}/no-adhoc-card`, `${PLUGIN_NAME}/no-arbitrary-type-spacing`];

/** 动效类规则:宿主直引动画库、页面容器挂 key、动画化布局属性、裸披露切换、原始动效时长类名。 */
export const MOTION_RULES = [
  `${PLUGIN_NAME}/no-direct-motion-import`,
  `${PLUGIN_NAME}/no-container-key-remount`,
  `${PLUGIN_NAME}/no-layout-animation`,
  `${PLUGIN_NAME}/no-raw-disclosure`,
  `${PLUGIN_NAME}/no-raw-motion-duration`,
];

/** 格式化 / 语言路径类规则:宿主手写日期数字格式化、把 /zh-CN 等前缀写死在路径里。 */
export const FORMAT_RULES = [`${PLUGIN_NAME}/no-raw-format`, `${PLUGIN_NAME}/no-hardcoded-locale-path`];

/**
 * 表格类规则(只看 JSX):数值列(右对齐 / 金额 / 数量)的 render 里放 Badge;
 * 行动作(列 render、表格 `actions.render`、`ListRow actions` / `below`)里的按钮不是文字链接(0.99:强调由位置决定)。
 */
export const TABLE_JSX_RULES = [`${PLUGIN_NAME}/no-badge-in-numeric-column`, `${PLUGIN_NAME}/row-action-emphasis`];

/** 表格列定义类规则(.ts 列文件同样要管):列的 onCell / onHeaderCell 返回水平 padding 内联样式(0.87);手写的操作列(0.99,只由 actionsColumn / actions.items 生成)。 */
export const TABLE_COLUMN_RULES = [`${PLUGIN_NAME}/no-cell-padding-style`, `${PLUGIN_NAME}/no-hand-built-actions-column`];

/** 表格类规则全集(关规则时用):`TABLE_JSX_RULES` + `TABLE_COLUMN_RULES`。 */
export const TABLE_RULES = [...TABLE_JSX_RULES, ...TABLE_COLUMN_RULES];

/** 测试约定类规则:可交互元素必须带 data-test-id(EasyUI 组件传 testId)。 */
export const TEST_ID_RULES = [`${PLUGIN_NAME}/require-data-test-id`];

/** 数据加载类规则:useAsyncData / useLongTask 的加载函数必须把 signal 透传给请求。 */
export const LOADER_RULES = [`${PLUGIN_NAME}/require-loader-signal`];

/** 刷新遮罩类规则:手写「变淡并禁点」的刷新遮罩改用 KeepPreviousFrame。 */
export const STALE_RULES = [`${PLUGIN_NAME}/no-hand-rolled-stale-overlay`];

/** 演示隔离类规则:演示代码必须被就地的环境变量比较守护,不能进正式包。 */
export const DEMO_RULES = [`${PLUGIN_NAME}/demo-import-guard`];

/** 页头类规则:页头只放标题、状态、数据截至、动作。 */
export const HEADER_RULES = [`${PLUGIN_NAME}/page-header-slots`];

/** 字段说明类规则:解释性文字放 Field `help`(?),不写成过长的 hint 或控件下方的一行小字。 */
export const FIELD_RULES = [`${PLUGIN_NAME}/field-help-text`];

/** 表单间距类规则:Field / 表单容器 / 模板区块上手写的纵向间距(space-y / gap / mt / mb / my / py)。 */
export const FORM_SPACING_RULES = [`${PLUGIN_NAME}/no-adhoc-form-spacing`];

/** 徽标类规则:徽标只表达状态 / 计数 / 异常 —— 文字短、跟在文字旁、只进状态列、一行最多 3 枚。 */
export const BADGE_RULES = [`${PLUGIN_NAME}/badge-usage`];

/** 卡片内联筛选规则:带 CardHeader 的 Card 内,禁止把 FilterBar / SegmentedToggle / FilterToggleChip 作为 CardBody / CardInset 首子节点单独占一行。 */
export const CARD_FILTER_RULES = [`${PLUGIN_NAME}/no-lonely-card-filter`];

/**
 * 类名规则:静态 className 里不存在的 ui-* / eui-* 库类、@theme 未登记的颜色、拼错的 Tailwind 工具类;
 * Button 上的负外边距(伸出省略格子被裁,对齐用 `variant="link" inline`)。
 */
export const CLASS_RULES = [`${PLUGIN_NAME}/no-unknown-class`, `${PLUGIN_NAME}/no-button-negative-margin`];

/** 浮层层级类规则:antd Modal / Drawer 须 destroyOnHidden。 */
export const LAYER_RULES = [`${PLUGIN_NAME}/require-antd-modal-destroy`];

/** 表单入口类规则:宿主不直接从 antd 引入 Form,用 EasyUI 的表单入口(带库级默认值,如不弹浏览器输入历史)。 */
export const FORM_ENTRY_RULES = [`${PLUGIN_NAME}/no-direct-antd-form`];

/** 库版本。写进插件 `meta.version`:ESLint 的结果缓存把它算进配置指纹,升级库(规则逻辑变了)后旧缓存自动作废。 */
const PLUGIN_VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;

const RULES = {
  "no-adhoc-card": noAdhocCard,
  "no-arbitrary-type-spacing": noArbitraryTypeSpacing,
  "no-direct-motion-import": noDirectMotionImport,
  "no-container-key-remount": noContainerKeyRemount,
  "no-layout-animation": noLayoutAnimation,
  "no-raw-disclosure": noRawDisclosure,
  "no-raw-motion-duration": noRawMotionDuration,
  "no-raw-format": noRawFormat,
  "no-hardcoded-locale-path": noHardcodedLocalePath,
  "no-badge-in-numeric-column": noBadgeInNumericColumn,
  "row-action-emphasis": rowActionEmphasis,
  "no-cell-padding-style": noCellPaddingStyle,
  "no-hand-built-actions-column": noHandBuiltActionsColumn,
  "require-data-test-id": requireDataTestId,
  "require-loader-signal": requireLoaderSignal,
  "no-hand-rolled-stale-overlay": noHandRolledStaleOverlay,
  "demo-import-guard": demoImportGuard,
  "page-header-slots": pageHeaderSlots,
  "badge-usage": badgeUsage,
  "field-help-text": fieldHelpText,
  "no-adhoc-form-spacing": noAdhocFormSpacing,
  "no-lonely-card-filter": noLonelyCardFilter,
  "no-unknown-class": noUnknownClass,
  "no-button-negative-margin": noButtonNegativeMargin,
  "require-antd-modal-destroy": requireAntdModalDestroy,
  "no-direct-antd-form": noDirectAntdForm,
};

export const easyUiPlugin = {
  meta: { name: "eslint-plugin-easy-ui", version: PLUGIN_VERSION },
  rules: RULES,
  configs: {
    recommended: {
      name: "easyui/recommended",
      rules: Object.fromEntries(Object.keys(RULES).map((name) => [`${PLUGIN_NAME}/${name}`, "error"])),
    },
  },
};

export default easyUiPlugin;
