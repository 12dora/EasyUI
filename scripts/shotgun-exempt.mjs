// 霰弹门禁:豁免注释的生效范围与「在用」计数。只依赖 node 内置模块。
//
// 一条带理由的豁免(注释最后一行 = L)管 L 与 L+1 两行;落在模块顶层变量声明里的特征,
// 还看声明首行(赋值行)与其上一行。豁免在分组之后、出结论之前剔除成员(见 shotgun-groups.mjs)。
// 「在用」= 真的压掉了一条结论(某个跨 ≥ 2 个文件的组里的成员,或一条属主特征)的豁免。
import { REGISTRY_RULE } from "./shotgun-registry.mjs";

const ERROR_TEXT = {
  reason: "霰弹豁免没写理由——豁免须写理由:写成「霰弹豁免：<为什么这里必须单独写一份>」,或删掉这条注释。",
  format: "豁免格式应为 霰弹豁免：理由——在「霰弹豁免」后面加冒号再写理由,或删掉这条注释。",
};

function hardError(file, line, code) {
  return { file: file.rel, line, rule: REGISTRY_RULE, message: `${file.rel}:${line} ${ERROR_TEXT[code]}` };
}

/** 给每个文件装上 `cover(line) -> 豁免 id | undefined`;返回格式错误 / 没写理由的硬失败。 */
export function prepareExemptions(files) {
  const hardErrors = [];
  for (const file of files) {
    const covered = new Map();
    for (const [line, , code, markLine] of file.features.ex) {
      if (code) {
        hardErrors.push(hardError(file, markLine, code));
        continue;
      }
      const id = `${file.rel}:${line}`;
      if (!covered.has(line)) covered.set(line, id);
      if (!covered.has(line + 1)) covered.set(line + 1, id);
    }
    file.cover = coverFor(covered, file.features.consts ?? []);
  }
  return hardErrors;
}

function coverFor(covered, consts) {
  if (covered.size === 0) return () => undefined;
  return (line) => {
    const direct = covered.get(line);
    if (direct !== undefined) return direct;
    const statement = consts.find(([start, end]) => line >= start && line <= end);
    return statement ? covered.get(statement[0]) : undefined;
  };
}

/** 豁免使用登记:mark(id) 记一次,count() = 在用的豁免条数。 */
export function exemptionUsage() {
  const used = new Set();
  return {
    mark: (id) => {
      if (id !== undefined) used.add(id);
    },
    count: () => used.size,
  };
}
