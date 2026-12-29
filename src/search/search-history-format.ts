/**
 * 检索记录的纯函数:短时间、相邻重复合并。无 React,单测可直接导入。
 */
import { formatDate, formatDateLabel, formatTime } from "../format";

/** 一条检索记录:`summary` 为宿主拼好的条件摘要,`at` 为检索时间(ISO 字符串或 Date)。 */
export interface SearchHistoryItem {
  id: string;
  summary: string;
  at: string | Date | null;
}

/**
 * 短时间(业务时区,EasyUI 格式化):今天只写「14:30」,其余写「10月17日 14:30」/「Oct 17 14:30」,
 * 跨年时日期带年份。值缺失或无法解析返回空串。
 */
export function formatHistoryTime(value: string | Date | null | undefined, locale: string, now: Date): string {
  if (!value) return "";
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  const time = formatTime(parsed);
  if (formatDate(parsed) === formatDate(now)) return time;
  return `${formatDateLabel(parsed, { locale, currentYear: Number(formatDate(now).slice(0, 4)) })} ${time}`;
}

/** 连续多条条件相同(翻页、重复点检索)只留最近一条;`keyOf` 缺省按摘要比较。 */
export function collapseHistoryRepeats<T extends SearchHistoryItem>(items: readonly T[], keyOf: (item: T) => string = (item) => item.summary): T[] {
  const out: T[] = [];
  let previous: string | null = null;
  for (const item of items) {
    const key = keyOf(item);
    if (key !== previous) out.push(item);
    previous = key;
  }
  return out;
}
