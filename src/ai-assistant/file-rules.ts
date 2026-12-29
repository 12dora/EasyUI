import { formatFileSize } from "../file-size";
import type { AiAssistantLabels } from "./ai-labels";
import type { AiFileRules } from "./types";

const MIB = 1024 * 1024;

/** 与服务端缺省一致;宿主可用 `fileRules` 覆盖。 */
export const DEFAULT_FILE_RULES: Required<AiFileRules> = {
  extensions: ["pdf", "png", "jpg", "jpeg", "webp", "docx", "xlsx", "xls", "csv", "txt", "eml", "msg"],
  maxFiles: 10,
  maxFileBytes: 20 * MIB,
  maxTotalBytes: 30 * MIB,
};

const extensionOf = (name: string): string => /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";

export const acceptOf = (rules: Required<AiFileRules>): string => rules.extensions.map((extension) => `.${extension}`).join(",");

/** 不合要求的第一个原因;整批不收(收一半会让人以为都在识别)。 */
export function fileProblem(files: readonly Pick<File, "name" | "size">[], rules: Required<AiFileRules>, labels: AiAssistantLabels): string | null {
  if (files.length > rules.maxFiles) return labels.fileCount(rules.maxFiles);
  const unsupported = files.find((file) => !rules.extensions.includes(extensionOf(file.name)));
  if (unsupported) return labels.fileType(unsupported.name);
  const large = files.find((file) => file.size > rules.maxFileBytes);
  if (large) return labels.fileSize(large.name, formatFileSize(rules.maxFileBytes));
  const total = files.reduce((sum, file) => sum + file.size, 0);
  return total > rules.maxTotalBytes ? labels.fileTotal(formatFileSize(rules.maxTotalBytes)) : null;
}
