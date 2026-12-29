/**
 * RepeatableRows 的双语默认文案(纯数据, 服务端也可 import)。
 */
import type { BilingualLabels } from "../label-locale";

export interface RepeatableRowsLabels {
  /** 还没有任何行时的添加按钮。 */
  add: string;
  /** 已有行时的添加按钮。 */
  addAnother: string;
  /** 卡片排版每张卡片标题行的行号;`position` 从 1 起。 */
  row: (position: number) => string;
  /** 行尾删除按钮的读屏名;`position` 从 1 起,同页多个删除钮因此各不相同。 */
  remove: (position: number) => string;
}

const zhCN = {
  add: "添加一行",
  addAnother: "再加一行",
  row: (position: number) => `第 ${position} 行`,
  remove: (position: number) => `删除第 ${position} 行`,
} satisfies RepeatableRowsLabels;

const en = {
  add: "Add row",
  addAnother: "Add another",
  row: (position: number) => `Row ${position}`,
  remove: (position: number) => `Remove row ${position}`,
} satisfies RepeatableRowsLabels;

export const REPEATABLE_ROWS_LABEL_CATALOG: BilingualLabels<RepeatableRowsLabels> = { name: "repeatableRows", "zh-CN": zhCN, en };
