/** PlateInput 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface PlateInputLabels {
  /** 还没选省份时省份格里的占位字。 */
  province: string;
  /** 省份按钮的读屏名。 */
  pickProvince: string;
  /** 省份面板里常用一组的标题。 */
  frequent: string;
  /** 省份面板里其余一组的标题。 */
  others: string;
  /** 候选下拉的读屏名。 */
  candidates: string;
  /** 还没选尾字时尾字格里的占位字。 */
  suffix: string;
  /** 尾字按钮的读屏名与悬停提示、尾字面板的读屏名。 */
  pickSuffix: string;
  /** 尾字面板里「去掉尾字」一格。 */
  noSuffix: string;
  /** 「添加挂车」按钮上的字(前面带 +)。 */
  addTrailerText: string;
  /** 「添加挂车」按钮的读屏名与悬停提示。 */
  addTrailer: string;
  /** 挂车输入框的读屏名。 */
  trailer: string;
  /** 挂车省份按钮的读屏名。 */
  trailerProvince: string;
  /** 挂车尾字(挂 / 超)切换按钮的读屏名。 */
  trailerKind: string;
  /** 删除挂车按钮的读屏名与悬停提示。 */
  removeTrailer: string;
}

export const PLATE_INPUT_LABEL_CATALOG: BilingualLabels<PlateInputLabels> = {
  name: "plateInput",
  "zh-CN": {
    province: "省",
    pickProvince: "选择省份",
    frequent: "常用",
    others: "全部",
    candidates: "候选车牌",
    suffix: "尾",
    pickSuffix: "选择尾字",
    noSuffix: "无",
    addTrailerText: "挂车",
    addTrailer: "添加挂车车牌",
    trailer: "挂车车牌",
    trailerProvince: "挂车省份",
    trailerKind: "挂车尾字",
    removeTrailer: "删除挂车车牌",
  },
  en: {
    province: "—",
    pickProvince: "Choose province",
    frequent: "Frequent",
    others: "All",
    candidates: "Plate suggestions",
    suffix: "…",
    pickSuffix: "Choose suffix",
    noSuffix: "None",
    addTrailerText: "Trailer",
    addTrailer: "Add trailer plate",
    trailer: "Trailer plate",
    trailerProvince: "Trailer province",
    trailerKind: "Trailer suffix",
    removeTrailer: "Remove trailer plate",
  },
};
