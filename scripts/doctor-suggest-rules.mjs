// `easyui-doctor --suggest`:宿主的 agent 指引(CLAUDE.md / AGENTS.md)没有引用随包发布的 UI-RULES.md 时给一条提示。
// 只读、静态;只给 warn(建议项不影响退出码)。UI-RULES.md 自 0.13.0 随包发布,低于该版本的宿主不提示。
import { versionAtLeast } from "./doctor-suggest-lib.mjs";
import { readText, warned } from "./doctor-util.mjs";

export const UI_RULES_FILE = "UI-RULES.md";
export const UI_RULES_SINCE = [0, 13, 0];

/** agent 指引文件:frontend 根与它的上一级(仓库根)。 */
const INSTRUCTION_FILES = ["CLAUDE.md", "AGENTS.md", "../CLAUDE.md", "../AGENTS.md"];

const FIX =
  "在 CLAUDE.md / AGENTS.md 加一行:「搭建界面前先读 UI-RULES.md(EasyUI 界面编写规则),路径见 `pnpm exec easyui-doctor --rules`」(见 docs/DISTRIBUTION.md)。";

/** versions 是各应用的库版本元组(未知为 null)。没有应用、全部已知且低于 0.13.0、或已有指引引用 UI-RULES.md 时返回 null,否则返回一条 warn。 */
export function suggestUiRules({ fs, versions }) {
  if (versions.length === 0 || versions.every((version) => version && !versionAtLeast(version, UI_RULES_SINCE))) return null;
  const present = INSTRUCTION_FILES.filter((file) => readText(fs, file) !== null);
  if (present.some((file) => readText(fs, file).includes(UI_RULES_FILE))) return null;
  const where = present.length === 0 ? "没有找到 CLAUDE.md / AGENTS.md" : `${present.join("、")} 没有引用 ${UI_RULES_FILE}`;
  return warned("suggest-ui-rules", present[0] ?? "", `${where},agent 搭界面时不知道 EasyUI 的界面编写规则`, FIX);
}
