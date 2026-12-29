/**
 * 日历名称表(纯数据叶子模块,服务端也可 import):英文月份缩写 / 全称、中文星期(周日起,与 `Date.getUTCDay()` 同序)。
 * 图表月份刻度、公司日历、日期日历 / 日程日历、数据截至文案都读这里,各处不再各写一份。
 */

export const EN_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export const EN_MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
] as const;

/** 周日起;周一起的展示顺序由各部件自己重排(见 `enterprise-calendar` 的 `weekdays`)。 */
export const ZH_WEEKDAYS_SUN_FIRST = ["日", "一", "二", "三", "四", "五", "六"] as const;
