import type { FacetOption, QueryField, QueryToken, SearchHistoryItem } from "@easy-enterprise/ui/search-ui";

/*
 * 检索工作台三页(分面、检索记录、检索式)共用的演示数据:热管散热器方向的专利。
 * 申请人均为虚构名称,公开号为虚构但符合格式(CN000000001A)。
 */

export const APPLICANTS: FacetOption[] = [
  { value: "example-a", label: "示例科技有限公司", count: 1286, namePinyin: "shilikejiyouxiangongsi", namePinyinInitials: "slkjyxgs", aliases: ["示例科技"] },
  { value: "example-b", label: "示例热工技术研究院", count: 954, namePinyin: "shiliregongjishuyanjiuyuan", namePinyinInitials: "slrgjsyjy" },
  { value: "example-c", label: "示例制造股份有限公司", count: 731, namePinyin: "shilizhizaogufenyouxiangongsi", namePinyinInitials: "slzzgfyxgs", aliases: ["示例制造"] },
  { value: "example-d", label: "示例热控材料有限公司", count: 512, namePinyin: "shilirekongcailiaoyouxiangongsi", namePinyinInitials: "slrkclyxgs" },
  { value: "example-e", label: "Example Thermal AB", count: 388 },
  { value: "example-f", label: "某某散热器制造厂", count: 247, namePinyin: "moumousanreqizhizaochang", namePinyinInitials: "mmsrqzzc" },
  { value: "example-g", label: "示例精密元件有限公司", count: 163, namePinyin: "shilijingmiyuanjianyouxiangongsi", namePinyinInitials: "sljmyjyxgs" },
  { value: "example-h", label: "Example Cooling Inc.", count: 92 },
  { value: "example-i", label: "示例应用研究所", count: 41, namePinyin: "shiliyingyongyanjiusuo", namePinyinInitials: "slyyyjs" },
  { value: "example-j", label: "某某机电技术有限公司", count: 0, disabled: true, namePinyin: "moumoujidianjishuyouxiangongsi", namePinyinInitials: "mmjdjsyxgs" },
];

export const YEARS: FacetOption[] = [
  [2024, 1500], [2023, 1650], [2022, 1500], [2021, 1300], [2020, 1100],
  [2019, 900], [2018, 750], [2017, 600], [2016, 400], [2015, 300],
].map(([year, count]) => ({ value: String(year), label: String(year), count: count! }));

export const COUNTRIES: FacetOption[] = [
  { value: "CN", label: "中国", count: 6000, aliases: ["CN"] },
  { value: "US", label: "美国", count: 1400, aliases: ["US"] },
  { value: "EP", label: "欧洲专利局", count: 950, aliases: ["EP"] },
  { value: "JP", label: "日本", count: 800, aliases: ["JP"] },
  { value: "WO", label: "世界知识产权组织", count: 650, aliases: ["WO", "PCT"] },
  { value: "KR", label: "韩国", count: 200, aliases: ["KR"] },
];

export const IPC: FacetOption[] = [
  { value: "F28D", label: "F28D 热交换装置与热管", count: 2311, aliases: ["热管"] },
  { value: "F28F", label: "F28F 散热片与传热元件", count: 1876, aliases: ["散热器"] },
  { value: "H05K", label: "H05K 电子设备冷却与封装", count: 1022 },
  { value: "H01L", label: "H01L 半导体器件散热", count: 813, aliases: ["芯片散热"] },
  { value: "G06F", label: "G06F 服务器与计算设备热管理", count: 506, aliases: ["液冷"] },
  { value: "F25B", label: "F25B 相变制冷与热泵", count: 214 },
];

export const LEGAL_STATUS: FacetOption[] = [
  { value: "active", label: "有效", count: 4200 },
  { value: "pending", label: "审中", count: 2800 },
  { value: "lapsed", label: "失效", count: 3000 },
];

/** 检索式可用的字段前缀。 */
export const QUERY_FIELDS: QueryField[] = [
  { key: "TTL", label: "标题", aliases: ["title"] },
  { key: "ABST", label: "摘要", aliases: ["abstract"] },
  { key: "CLMS", label: "权利要求", aliases: ["claims"] },
  { key: "DESC", label: "说明书", aliases: ["description"] },
  { key: "TAC", label: "标题摘要权利要求", description: "标题 + 摘要 + 权利要求" },
  { key: "AN", label: "申请人", aliases: ["applicant"] },
  { key: "IN", label: "发明人", aliases: ["inventor"] },
  { key: "IPC", label: "IPC", description: "IPC 分类号" },
  { key: "PN", label: "公开号", aliases: ["publication"] },
];

const FIELD_PREFIX = /^(?:[A-Za-z]+|[一-鿿]+)[:：]/;
const OPERATOR = /^(?:AND|OR|NOT)(?![A-Za-z0-9])/;
const RANGE = /^\[[^\]]*\]?/;
const PHRASE = /^"[^"]*"?/;

/** 演示用的轻量切分(真实宿主的语法与解析在服务端,前端只做同口径的着色)。 */
export function demoTokenize(text: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  let at = 0;
  while (at < text.length) {
    const rest = text.slice(at);
    const match = matchToken(rest, at === 0 || /[\s(]/.test(text[at - 1]!));
    if (match) tokens.push({ start: at, end: at + match.length, kind: match.kind });
    at += match ? match.length : 1;
  }
  return tokens;
}

function matchToken(rest: string, wordStart: boolean): { length: number; kind: QueryToken["kind"] } | null {
  const rules: [RegExp, QueryToken["kind"], boolean][] = [
    [PHRASE, "phrase", false],
    [RANGE, "range", false],
    [/^[()]/, "paren", false],
    [OPERATOR, "operator", true],
    [FIELD_PREFIX, "field", true],
    [/^[^\s()"]+\*/, "wildcard", true],
  ];
  for (const [pattern, kind, needsWordStart] of rules) {
    if (needsWordStart && !wordStart) continue;
    const found = pattern.exec(rest);
    if (found) return { length: found[0].length, kind };
  }
  return null;
}

/** 检索记录:最新在前;相邻两条相同(翻页)在浮层里合并。 */
export const HISTORY: SearchHistoryItem[] = [
  { id: "h01", summary: 'TAC:"热管散热器" AND 均热板', at: "2026-10-31T05:42:00Z" },
  { id: "h02", summary: 'TAC:"热管散热器" AND 均热板', at: "2026-10-31T05:41:00Z" },
  { id: "h03", summary: "AN:示例科技有限公司 AND IPC:F28D", at: "2026-10-31T02:15:00Z" },
  { id: "h04", summary: "标题:微通道热管 AND 公开日:[2020-01-01 TO 2024-12-31]", at: "2026-10-30T09:03:00Z" },
  { id: "h05", summary: "PN:CN000000001A", at: "2026-10-30T07:20:00Z" },
  { id: "h06", summary: "CLMS:(热管 AND 散热片) NOT 风冷", at: "2026-10-29T03:48:00Z" },
  { id: "h07", summary: '"heat pipe radiator" AND cooling', at: "2026-10-28T08:12:00Z" },
  { id: "h08", summary: "IPC:F28D15/02 AND 申请人:示例制造股份有限公司", at: "2026-10-27T01:30:00Z" },
  { id: "h09", summary: "摘要:烧结铜粉毛细芯", at: "2026-10-24T06:05:00Z" },
  { id: "h10", summary: "TTL:均热板 AND 焊接", at: "2026-10-21T02:40:00Z" },
  { id: "h11", summary: "说明书:环路热管 AND 服务器", at: "2026-10-17T08:00:00Z" },
  { id: "h12", summary: "AN:Example Thermal AB", at: "2025-12-02T03:00:00Z" },
];
