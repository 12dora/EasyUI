/** 纯文字状态(`none`、启用 / 停用、依赖卡片的正常态)共用的类:不换行、不被 flex 挤成一字一行、行高继承所在文字行;`faint` = 更淡的「关 / 停用」。内部模块,不对外导出。 */
export const STATUS_TEXT_CLASS = "shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft";
export const STATUS_TEXT_FAINT_CLASS = "shrink-0 whitespace-nowrap leading-[inherit] text-ink-faint";
