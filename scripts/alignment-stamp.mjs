// 发版印章:gates.sh 的几何巡检(alignment 项目,全量)在某个树上通过后写
// node_modules/.cache/easyui-gates/alignment-<树哈希>.ok;pack.mjs 打正式包(--out)前核对 HEAD^{tree} 的印章。
// 门禁在本地运行,发版前必须通过 pnpm gates,由打包入口兜底核对印章。
//
// 判定是纯函数(alignmentStampErrors),读 git / 磁盘的部分(readTreeState)单独放在下面。
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export const STAMP_DIR = "node_modules/.cache/easyui-gates";
export const SKIP_STAMP_FLAG = "--skip-alignment-stamp";

export const stampFile = (tree) => `alignment-${tree}.ok`;

/**
 * @param {{ tree: string | null, dirtyFiles: string[] | null, stampExists: boolean, skipStamp?: boolean }} state
 *   tree:HEAD^{tree}(没有 git 为 null);dirtyFiles:`git status --porcelain` 的行(查询失败为 null);
 *   skipStamp:应急旗标,只豁免「没有印章」一项;取不到 git 状态、工作区不干净照常拒绝(发包内容必须等于已提交的树)。
 * @returns {string[]} 错误列表,空数组表示可以打包。
 */
export function alignmentStampErrors({ tree, dirtyFiles, stampExists, skipStamp = false }) {
  if (!tree || dirtyFiles === null) return ["取不到 git 状态(HEAD 树哈希),无法核对几何巡检印章。"];
  if (dirtyFiles.length > 0) {
    const shown = dirtyFiles.slice(0, 5).join("、");
    return [`工作区不干净(${dirtyFiles.length} 项:${shown}${dirtyFiles.length > 5 ? " 等" : ""}):发布包必须从已提交的干净树打出。`];
  }
  if (!stampExists && !skipStamp) {
    return [`HEAD 树 ${tree.slice(0, 12)} 没有通过的几何巡检印章(${STAMP_DIR}/${stampFile(tree)})。先在这棵树上跑 pnpm gates(全量,含 alignment),通过后再 pnpm release:pack。`];
  }
  return [];
}

/** 应急放行时的醒目警告。 */
export const SKIP_STAMP_WARNING = [
  "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!",
  `!!! ${SKIP_STAMP_FLAG}:跳过了「几何巡检在当前提交上通过」的发版核对。`,
  "!!! 门禁在本地运行,这是布局回归最后一道关;仅限应急,事后必须补跑 pnpm gates 并在 Release 说明里写明。",
  "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!",
].join("\n");

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

/** 读 HEAD 树哈希 / 工作区脏文件 / 印章是否存在;git 不可用时对应字段为 null。 */
export function readTreeState(root) {
  try {
    const tree = git(root, ["rev-parse", "HEAD^{tree}"]).trim();
    const dirtyFiles = git(root, ["status", "--porcelain"]).split("\n").filter(Boolean);
    return { tree, dirtyFiles, stampExists: existsSync(path.join(root, STAMP_DIR, stampFile(tree))) };
  } catch {
    return { tree: null, dirtyFiles: null, stampExists: false };
  }
}
