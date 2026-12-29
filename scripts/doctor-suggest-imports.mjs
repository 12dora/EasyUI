// `easyui-doctor --suggest` 的 import 检测器:从裸根入口 `@easy-enterprise/ui` 导入,可以拆到子路径。
// 拆法与 `easyui-codemod subpath-imports` 同一个规划器(codemod-subpath-plan.mjs),所以这里提示什么,codemod 就改成什么。
import { SURFACE_FILE, ownPackageText, planRootImports, subpathIndex } from "./codemod-subpath-plan.mjs";
import { finding } from "./doctor-suggest-ast.mjs";
import { PACKAGE_NAME } from "./doctor-util.mjs";

const MAX_SHOWN = 4;

/** 已安装包的 api-surface.json / package.json;装的包里没有 surface 时两者都取 CLI 自己的包,保证成对。 */
export function surfaceTexts(lib) {
  const installed = lib.readPackageFile?.(SURFACE_FILE);
  if (installed) return [installed, lib.readPackageFile("package.json")];
  return [ownPackageText(SURFACE_FILE), ownPackageText("package.json")];
}

function replacementOf(statements) {
  const shown = statements.slice(0, MAX_SHOWN).join("\n");
  return statements.length > MAX_SHOWN ? `${shown}\n…(共 ${statements.length} 条)` : shown;
}

/** 文件里来自裸根入口的 import:有名字能拆到子路径时,整个文件报一条(没有可拆的名字不报)。 */
export function detectRootImport(ctx) {
  const root = ctx.sf.statements.find(
    (statement) => ctx.ts.isImportDeclaration(statement) && ctx.ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === PACKAGE_NAME && statement.importClause,
  );
  if (!root) return [];
  const index = subpathIndex(...surfaceTexts(ctx.lib));
  if (!index) return [];
  const plan = planRootImports({ ts: ctx.ts, sf: ctx.sf, index });
  if (plan.moves === 0) return [];
  return [
    finding(ctx, "suggest-root-import", root, {
      detail: `从根入口 ${PACKAGE_NAME} 导入会让 bundler / vitest 转换整个库,其中 ${plan.moves} 个名字可以改从子路径导入`,
      fix: "运行 `easyui-codemod subpath-imports`(预览,确认后加 `--write`)改成最具体的子路径入口;根入口里没有子路径的名字保留原样。",
      replacement: replacementOf(plan.statements),
    }),
  ];
}
