// 转换 `subpath-imports`:把 `@easy-enterprise/ui` 根入口的 import 拆到最具体的子路径入口。
//   import { Button, type ButtonProps, DataTable } from "@easy-enterprise/ui";
//   → import { Button, type ButtonProps } from "@easy-enterprise/ui/primitives/button";
//     import { DataTable } from "@easy-enterprise/ui/table";
// 为什么:根入口把整个库重新导出,bundler / vitest 只要碰到它就得转换全库;子路径只加载用到的那一片。
// 规则、事实来源与例外见 codemod-subpath-plan.mjs;`export * from`、`import * as`、默认导入、带注释的 import 一律不动。
import { UsageError } from "./doctor-core.mjs";
import { LIBRARY, lineOf, visit } from "./codemod-ast.mjs";
import { SURFACE_FILE, hasRootImport, planRootImports, subpathIndex } from "./codemod-subpath-plan.mjs";

function missingSurface() {
  return new UsageError(
    `找不到可用的 ${SURFACE_FILE}:已安装的 ${LIBRARY} 没有附带它(0.12.0 起随包发布),本 CLI 所在的包里也没有。先把宿主依赖升到 >=0.12.0 再运行。`,
  );
}

const ROOT_MOCK = "root-mock";
const MOCK_RECEIVERS = new Set(["vi", "jest"]);
const MOCK_METHODS = new Set(["mock", "doMock", "unmock", "doUnmock"]);

/** 测试里对裸根入口的 `vi.mock("@easy-enterprise/ui")` / `jest.mock(…)` 调用 → 提示(不自动改写)。 */
function findRootMocks({ ts, sf }) {
  const notes = [];
  visit(ts, sf, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
    const { expression: receiver, name } = node.expression;
    const first = node.arguments[0];
    const bareRoot = first && ts.isStringLiteralLike(first) && first.text === LIBRARY;
    if (!bareRoot || !ts.isIdentifier(receiver) || !MOCK_RECEIVERS.has(receiver.text) || !MOCK_METHODS.has(name.text)) return;
    notes.push({
      line: lineOf(sf, node.getStart(sf)),
      kind: "info",
      code: ROOT_MOCK,
      message: `${receiver.text}.${name.text}("${LIBRARY}") 只拦截根入口；import 改成子路径后这条 mock 不再生效，请改成 mock 对应的子路径`,
    });
  });
  return notes;
}

export const subpathImportsTransform = {
  name: "subpath-imports",
  summary: `${LIBRARY} 根入口的 import 拆到最具体的子路径入口(减少 bundler / vitest 的转换量)`,
  triggers: [LIBRARY],
  transform(ctx) {
    const mocks = findRootMocks(ctx);
    if (!hasRootImport(ctx.ts, ctx.sf)) return { edits: [], notes: mocks };
    const index = subpathIndex(ctx.packageText(SURFACE_FILE), ctx.packageText("package.json"));
    if (!index) throw missingSurface();
    const { edits, notes } = planRootImports({ ts: ctx.ts, sf: ctx.sf, index });
    return { edits, notes: [...notes, ...mocks] };
  },
  /** 汇总：mock 了裸根入口的测试文件(改写源码 import 后这些 mock 会静默失效)。 */
  finish(files) {
    const mocked = files.filter((entry) => entry.notes.some((note) => note.code === ROOT_MOCK)).map((entry) => entry.file);
    if (mocked.length === 0) return [];
    const message = `${mocked.length} 个文件 mock 了根入口 ${LIBRARY}：源码 import 改成子路径后，这些 mock 不再拦截任何东西（测试会静默用真组件或直接失败）。codemod 不会自动改 mock，请逐个改成 mock 对应的子路径（例如 vi.mock("${LIBRARY}/primitives/button", …)）：`;
    return [{ code: ROOT_MOCK, message, files: mocked }];
  },
};
