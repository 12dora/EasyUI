import type { AiEvidence, AiSource } from "./types";

/** 在原文里找识别依据。原文按纯文字处理;比对时忽略空白、全半角与大小写(PDF 换行会把一句话拆开)。 */

export interface SourceSection {
  /** 正文为 `body`;附件为 `文件 id` 或 `文件 id#页码`。 */
  key: string;
  file?: string;
  page?: number;
  text: string;
}

export interface EvidenceRange {
  section: string;
  start: number;
  end: number;
}

export function sectionsOf(source: AiSource): SourceSection[] {
  const body = source.text ? [{ key: "body", text: source.text }] : [];
  const files = (source.files ?? []).flatMap((file): SourceSection[] => {
    if (file.pages) return file.pages.map((text, index) => ({ key: `${file.id}#${index + 1}`, file: file.id, page: index + 1, text }));
    return [{ key: file.id, file: file.id, text: file.text ?? "" }];
  });
  return [...body, ...files];
}

/** 压缩后的文字与每个字符在原文里的位置。 */
function compact(text: string): { text: string; at: number[] } {
  let out = "";
  const at: number[] = [];
  let index = 0;
  for (const char of text) {
    const folded = char.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
    for (let i = 0; i < folded.length; i += 1) at.push(index);
    out += folded;
    index += char.length;
  }
  return { text: out, at };
}

function charLength(text: string, index: number): number {
  return (text.codePointAt(index) ?? 0) > 0xffff ? 2 : 1;
}

function findIn(section: SourceSection, needle: string): EvidenceRange | null {
  const hay = compact(section.text);
  const from = hay.text.indexOf(needle);
  if (from < 0) return null;
  const last = hay.at[from + needle.length - 1] ?? 0;
  return { section: section.key, start: hay.at[from] ?? 0, end: last + charLength(section.text, last) };
}

/** 指明了附件 / 页码的先找那一处,再找其余部分;找不到返回 `null`。 */
export function locateEvidence(sections: readonly SourceSection[], evidence: AiEvidence): EvidenceRange | null {
  const needle = compact(evidence.quote).text;
  if (!needle) return null;
  const rank = (section: SourceSection) => (section.file === evidence.file ? 0 : 2) + (evidence.page === undefined || section.page === evidence.page ? 0 : 1);
  for (const section of [...sections].sort((a, b) => rank(a) - rank(b))) {
    const found = findIn(section, needle);
    if (found) return found;
  }
  return null;
}
