/**
 * `EditableTable` 的公开类型(列定义、属性)与内部行记录。
 */
import type { ColumnFit } from "./width-budget";
import type { FormListFieldData } from "antd";
import type { ReactNode, Ref } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import type { DataTableLabels } from "./data-table";
import type { EditableTableLabels } from "./editable-table-labels";
import type { ValueKind } from "../value-kind";
import type { MobileColumnRole } from "./table-columns";
import type { TableDensity } from "./table-density";
import type { TableMobileMode } from "./table-cards-mode";
import type { PasteContext } from "./editable-table-paste";
import type { EditableTableActions } from "./editable-table-cells";

export type EditableNamePath = string | number | ReadonlyArray<string | number>;

/**
 * 可编辑表格的一列。`key` = 行值里的字段名(也是 testId 的末段)。
 *
 *   { key: "qty", title: "数量", width: 120,
 *     editor: (field) => (
 *       <FormField name={[field.name, "qty"]} label="数量" rules={[{ required: true }]}>
 *         <FieldInputNumber />
 *       </FormField>
 *     ) }
 *
 * - `editor` 渲染这一格的 `FormField`(名字用 Form.List 的相对名 `[field.name, key]`);单元格里 Field 自动用
 *   `labelPlacement="hidden"`(标签只给读屏,表头已是标签;`help` 的 ? 在控件右侧),手机编辑面板里照常显示。
 *   格内校验错误不占版面(Field `errorDisplay` 缺省 `tooltip`):控件红框,悬停 / 聚焦控件时在上方浮出原文,所在行不被撑高;面板里照常写在控件下方。
 *   不给 `editor` = 只读列(如按行值算出的金额)。每格的编辑器整张表只挂一份,表格 / 卡片 / 面板之间只搬位置。
 *   编辑器身份 = 行 key + 列 `key`:宿主换了一份同 key 的列对象,输入框不重挂(值、焦点都在),`editor` 闭包没变的列不重调,变了的用新闭包重渲染;
 *   按 key 增删的列正常挂上 / 卸下。
 * - `render` = 非编辑态的显示(行模式里没在编辑的行、手机卡片、只读列);缺省显示文字 / 数字,空值为「—」,
 *   日期 / 对象类取值要给 `render`。
 */
export interface EditableColumn<T extends object> {
  key: string;
  title: ReactNode;
  /** 表头标题的纯文字,只用来按表头定列宽;`title` 是函数组件时给(见 `MobileColumn.headerText`)。 */
  headerText?: string;
  editor?: (field: FormListFieldData, index: number) => ReactNode;
  render?: (value: unknown, row: T, index: number) => ReactNode;
  width?: number;
  align?: "left" | "center" | "right";
  fixed?: "left" | "right";
  /** 表头显示必填星号(格内标签只给读屏;校验仍写在 `editor` 的 `rules` 里)。 */
  required?: boolean;
  /** 手机卡片里的角色(见 `MobileColumn.mobile`);`"hidden"` 只是卡片里不显示,编辑器照样挂着、校验,编辑面板里照常出现。 */
  mobile?: MobileColumnRole;
  /**
   * 值类型,决定默认列宽(`VALUE_KIND_WIDTH`,数字 / 日期类与 `DataTable` 列预设同宽),显式 `width` 优先:
   * `money` / `quantity` / `percent` / `date` / `code`(单号 / 短码)/ `select`(短字典)定宽;`picker`(实体选择器)/ `text` 弹性,
   * 容器有余量时均分余量。每列都有 `width` 或 `kind` 时表格用定宽布局(`tableLayout="fixed"`),单元格里的控件不会把列撑宽,
   * 典型 6 列明细在 900px 内不横向滚动,只有各列下限之和超出容器才滚。明细列请声明 `kind`,不要手写宽度。
   */
  kind?: ValueKind;
  /**
   * 按内容定宽(同 AG Grid `autoSizeColumns`:实测后夹在上下限之间):列宽 = 格里实际显示的最宽内容 —— 下拉 / 选择器取已选名字与选项里最宽的
   * (`FieldSelect` / `EntityPicker` 报给表格;宿主自己的控件用 `useReportContentTexts`),输入框取值,只读 / 显示格取渲染出的文字。
   * 下限 = `min`(缺省值类型的下限或定宽),不小于表头所需;上限 = `max`(缺省 `FIT_MAX_WIDTH` 320px)。显式 `width` 优先,不量。
   * 首帧绘制前量好;行 / 选项变化时重量,只在变窄超过几像素且焦点不在这一列时才收窄(下拉开着、正在输入时列宽不跳)。
   */
  fit?: EditableColumnFit;
  /**
   * 余量的分配权重:容器比各列宽之和宽时,多出的宽度按 `grow` 比例分给各列。缺省:弹性类型(`picker` / `text`、没写 `kind`)1,
   * 定宽类型 0;`grow: 0` 让弹性列停在下限(或 `fit` 量出的宽)。表格里任一列写了 `fit` 或 `grow` 才按权重分,否则弹性列照旧均分余量。
   */
  grow?: number;
  /**
   * 表格式编辑(`variant="sheet"`)里粘贴多格(从 Excel 复制的制表符分隔文字)时,这一列怎样接收一格文字:返回写进表单的值,
   * `PASTE_REJECT`(保留原值,这一格显示「无匹配选项」),或 `pasteResult(value, patch)`(同时写这一行的联动字段)。
   * `row` 是这一行当前的值(含同一行左边各列刚贴进去的值与联动),`context` = `{ index, form }`。
   * 缺省按值类型:`quantity` / `money` / `percent` / `number` 解析数字(去掉千分位、空格与 %,不是数字则拒收),
   * `text` / `code` 取去掉首尾空白的文字,其余(`select` / `picker` / 日期 / 没写 `kind`)一律拒收 —— 选项类列请给 `paste`,
   * 把名字换成选项值(找不到返回 `PASTE_REJECT`),不要收自由文字。
   * 粘贴经 `setFields` 写入,不经编辑器的 `onChange`、也不触发 `Form onValuesChange`:编辑器 `onChange` 里做的联动
   * (选了产品带出类别、清掉型号)要在这里用 `patch` 一并给出,否则这一行会半新半旧。没有 `editor` 的列跳过。
   */
  paste?: (text: string, row: T, context: PasteContext) => unknown;
  /**
   * `false`:与上一行(同一分组)显示的值相同时,这一格平时留空(合并单元格的观感),悬停 / 焦点在这一行时照常显示控件与值。
   * 只是显示上的省略,值、校验、提交都不变。
   */
  repeat?: false;
  /**
   * 编辑器画的是什么:`"control"`(缺省)= 表单控件(`FormField`),格内顶对齐,报错时控件不跟着居中;
   * `"display"` = 只读内容(文字、标记、行内链接按钮,如「客户型号 / 未登记 · 登记」),表格里占一个控件高(32px)并垂直居中,
   * 与同行输入框对齐(同只读列的值)。没有可编辑值的列请只给 `render`,不要用 `editor` 画文字。
   */
  cell?: "control" | "display";
}

/** 列的按内容定宽:`true` 用缺省上下限,或给 `{ min, max }`(px)。 */
export type EditableColumnFit = ColumnFit;

/**
 * 分组合计行(`summary`):每段连续同组的行后面一条只读合计行,最后一条总计行(多于一组时;没给 `groupBy` 时总是有)。
 * 合计行不是表单行:不能拖动、不进键盘上下移动,标题格是行标题(`role="rowheader"`);手机卡片里不显示。
 */
export interface EditableSummary<T extends object> {
  /** 分组键(如「类别」);相邻且键相同的行为一组。不给 = 整张表一组。 */
  groupBy?: (row: T) => string;
  /** 合计行的标题,写在第一列;总计行传 `null`(给了 `total` 时用 `total`)。 */
  label: (group: string | null) => ReactNode;
  /** 各列的合计内容(按列 key),参数是这一组(总计行为全部)行的值。 */
  cells: Partial<Record<string, (rows: T[]) => ReactNode>>;
  /** 总计行标题;缺省 `label(null)`。 */
  total?: ReactNode;
}

/** 表格外观:`"default"` 每格一个带边框的控件;`"sheet"` 表格式(网格线、无边框控件、方向键 / 回车换格、粘贴多格)。 */
export type EditableTableVariant = "default" | "sheet";

/** 编辑方式:`"cell"` 每格一直是编辑器;`"row"` 一次只编辑一行(编辑 → 保存 / 取消)。 */
export type EditableTableMode = "cell" | "row";

/**
 * 行身份 = Form.List 的 `key`(移行 / 删行不变),没有 `rowKey`:按行值里的字段做身份,编辑那个字段就会重挂整行,
 * 新行也还没有 id。服务端按「行 id」报错时,宿主先换算成行号再交给 `useServerErrors`(`lines[2].qty`)。
 */
interface EditableTableBase<T extends object> {
  /** Form.List 的名字(放在宿主 antd `Form` 里;在外层 Form.List 里时为相对名)。 */
  name: EditableNamePath;
  columns: ReadonlyArray<EditableColumn<T>>;
  /** 缺省 `"cell"`。 */
  mode?: EditableTableMode;
  /**
   * 表格上方的错误汇总(`FormErrorSummary`);缺省 true。列出提交(`<form>` submit 事件)时的各行错误,
   * 以及编辑器看不见的行上的错误(`form.submit()` / `validateFields()` 校验出的也在内);输入中新出的错误不进汇总。
   * `false` 只去掉汇总(宿主用自己的页级汇总);行上「编辑」按钮的错误标记照旧。
   */
  errorSummary?: boolean;
  /** 窄处形态,同表格 `mobile`:卡片形态下每行在编辑面板(SlideOver)里编辑。 */
  mobile?: TableMobileMode;
  density?: TableDensity;
  /** 没有行时的空状态。 */
  empty?: ReactNode;
  labels?: Partial<EditableTableLabels>;
  /** 内部 `ClientTable` 的文案(排序拖柄、卡片等)逐键覆盖。 */
  tableLabels?: Partial<DataTableLabels>;
  locale?: UiLocale;
  /** 编辑面板、删除确认与错误汇总滚动的动效覆盖。 */
  motion?: MotionProp;
  /**
   * 缺省 `"default"`。`"sheet"` = 表格式编辑:每格网格线、控件无边框(焦点落在格上)、行高 = 控件高、表头吸顶,
   * 拖柄 / 删除只在悬停或焦点在行内时出现,添加按钮是表格末尾一条安静的行;
   * ↑↓ 移到上一行 / 下一行的同一列(下拉展开中、多行文字里不拦),输入框里回车提交并下移,Esc 在展开的下拉里只收起下拉;
   * 粘贴多格(Excel 复制的制表符分隔文字)从当前格向右、向下填,行不够时添加(到 `max` 为止),每列按 `paste` 接收。
   * 选项类列(产品、包装、型号)仍是下拉 / 选择器,不变成自由文字。
   */
  variant?: EditableTableVariant;
  /** 分组合计行与总计行(见 `EditableSummary`)。 */
  summary?: EditableSummary<T>;
  /**
   * 表格动作(`insertBelow` / `move`,同 `useEditableTableActions()`)交给表格外的宿主:工具条、分组整理面板等不在单元格里的入口用它,
   * 不必把组件塞进某一格的编辑器。`const actions = useRef<EditableTableActions<Line>>(null)` → `actionsRef={actions}`。
   */
  actionsRef?: Ref<EditableTableActions<T>>;
  /**
   * 根节点;表格 `-table`,单元格 `-row-<i>-cell-<key>`,行动作 `-row-<i>-edit|save|cancel|remove`,
   * 添加 `-add`,错误汇总 `-errors`,编辑面板 `-sheet`(字段 `-sheet-cell-<key>`,按钮 `-sheet-save|cancel|done`),
   * 删除确认 `-remove-confirm`。列 key 只出现在 `cell-` 之后,不会与内部部件撞名。
   */
  testId: string;
}

/** `newRow` 的锚点:在这一行下方插入。`group` = `summary.groupBy(row)`(没有分组为 `null`)。 */
export interface NewRowAnchor<T extends object> {
  row: T;
  index: number;
  group: string | null;
}

/** 明细行模式(缺省):行可增删移。 */
export interface EditableTableListProps<T extends object> extends EditableTableBase<T> {
  catalog?: false;
  /**
   * 新行的初始值;不给时为空对象。「在下方插入」时带上锚点行(`anchor` = 那一行的值、下标与分组键),
   * 分组表里据此让新行留在同一组(如 `(anchor) => ({ section: anchor?.row.section })`);末尾添加、粘贴加行时不带。
   */
  newRow?: (anchor?: NewRowAnchor<T>) => Partial<T>;
  /** 最多几行;到了以后添加按钮受阻并说明原因。 */
  max?: number;
  /** 最少保留几行,缺省 0;行数 ≤ `minRows` 时行上的「删除」不显示(不是置灰)。 */
  minRows?: number;
  /** 删除前用 `ConfirmAction` 确认;缺省直接删除。 */
  removeConfirm?: boolean;
  /** 行拖拽排序(拖柄 / 键盘 / 紧凑版式上移下移,同表格 `sortable`),结果经 Form.List `move` 写回。 */
  sortable?: boolean;
  /**
   * 行上「在下方插入」:在这一行后面插入一行(`newRow()` 作初始值,到 `max` 受阻),焦点进新行。给字符串即按钮文字。
   * 宿主自己的入口(如分组旁的「+」)用 `useEditableTableActions().insertBelow(index)`。
   */
  insertBelow?: boolean | string;
}

/**
 * 目录模式:行集合由宿主固定(如「工作类型 × 选用模型」),值仍在 Form.List 里、随表单 / `SaveBar` 保存。
 * 没有「添加一行」、没有行上「删除」、不能拖动排序(行序是业务顺序);`newRow` / `max` / `minRows` / `removeConfirm` / `sortable` 与它同用是类型错误。
 * 行由宿主写进表单值(`initialValues` / `setFieldsValue`),需要标识行的字段(如工作类型 id)放在行值里,列 `render` 读它。
 * 分组标题行表格暂不支持,分组由宿主用多张目录表(各取一段 Form.List)或「分组」列表达。
 */
export interface EditableTableCatalogProps<T extends object> extends EditableTableBase<T> {
  catalog: true;
  newRow?: never;
  max?: never;
  minRows?: never;
  removeConfirm?: never;
  sortable?: never;
  insertBelow?: never;
}

export type EditableTableProps<T extends object> = EditableTableListProps<T> | EditableTableCatalogProps<T>;

/** 交给 ClientTable 的行:Form.List 的字段 + 当前下标。行身份 = `key`(Form.List 维护,移行 / 删行不变)。 */
export interface EditableRow {
  key: number;
  name: number;
  index: number;
}
