/**
 * DataAsOf / formatDataAsOf 的双语默认文案(纯数据, 服务端也可 import)。
 * `closedThrough` 收到的是不补零的月份数字("9"), 英文版转成月份名。
 */
import { EN_MONTHS_LONG } from "../calendar-names";
import type { BilingualLabels } from "../label-locale";
import type { DataAsOfLabels } from "./data-as-of-format";

const zhCN = {
  at: (time) => `数据截至 ${time}`,
  closedThrough: (month) => `已月结至 ${month} 月`,
} satisfies Required<DataAsOfLabels>;

const en = {
  at: (time) => `Data as of ${time}`,
  closedThrough: (month) => `Books closed through ${EN_MONTHS_LONG[Number(month) - 1] ?? month}`,
} satisfies Required<DataAsOfLabels>;

export const DATA_AS_OF_LABEL_CATALOG: BilingualLabels<DataAsOfLabels> = { name: "dataAsOf", "zh-CN": zhCN, en };
