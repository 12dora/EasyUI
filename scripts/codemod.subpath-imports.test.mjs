/**
 * `subpath-imports` 转换与共用规划器的单测:拆分规则(最具体 = 导出最少)、type / 别名 / 注释 / 格式保留、
 * 未知名字留在根入口、同文件多条根 import 合并、已是子路径的 import 与 `export * from` 不动、幂等。
 * 夹具是缩小的 api-surface.json(见 __fixtures__/subpath-surface.mjs)。
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { UsageError, findTransform, transformText } from "./codemod-core.mjs";
import { buildSubpathIndex, ownPackageText } from "./codemod-subpath-plan.mjs";
import { PACKAGE_TEXT, SURFACE_TEXT, fixturePackageText } from "./__fixtures__/subpath-surface.mjs";

const ROOT = "@easy-enterprise/ui";

function run(text, packageText = fixturePackageText) {
  const outcome = transformText({ ts, transform: findTransform("subpath-imports"), file: "sample.tsx", text, packageText });
  return outcome ?? { before: text, after: text, edits: 0, notes: [] };
}

const messages = (outcome) => outcome.notes.map((note) => note.message);

describe("buildSubpathIndex:最具体的入口", () => {
  const index = buildSubpathIndex(SURFACE_TEXT, PACKAGE_TEXT);

  it("叶子入口优先于区域入口;并列取导出更少 / 路径更短", () => {
    expect(index.subpathOf("Button")).toBe(`${ROOT}/primitives/button`);
    expect(index.subpathOf("Card")).toBe(`${ROOT}/primitives/card`);
    expect(index.subpathOf("Field")).toBe(`${ROOT}/primitives`);
    expect(index.subpathOf("CONTROL")).toBe(`${ROOT}/control-tokens`);
    expect(index.subpathOf("DURATION")).toBe(`${ROOT}/motion`);
  });

  it("排除 ./testing 与 /index 别名;种类与根入口不一致、只在根入口的名字没有子路径", () => {
    expect(index.subpathOf("invalidateAsyncData")).toBe(`${ROOT}/data`);
    expect(index.subpathOf("AntdThing")).toBe(`${ROOT}/antd`);
    expect(index.subpathOf("Dup")).toBeNull();
    expect(index.subpathOf("EasyUIProvider")).toBeNull();
    expect(index.subpathOf("constructor")).toBeNull();
  });

  it("读不到 surface 返回 null;package.json 里没放行的入口不选", () => {
    expect(buildSubpathIndex(null, PACKAGE_TEXT)).toBeNull();
    expect(buildSubpathIndex("not json", PACKAGE_TEXT)).toBeNull();
    const narrow = JSON.stringify({ exports: { ".": "./x.ts", "./primitives": "./p.ts" } });
    expect(buildSubpathIndex(SURFACE_TEXT, narrow).subpathOf("Button")).toBe(`${ROOT}/primitives`);
  });
});

describe("subpath-imports", () => {
  it("值与 type 混合:按子路径拆开,保留 type 修饰与别名,按首次出现排序", () => {
    const source = `import { Button, type ButtonProps, DataTable, Card as UiCard, useAsyncData } from "${ROOT}";\n\nexport const x = 1;\n`;
    const { after, edits } = run(source);
    expect(edits).toBe(1);
    expect(after).toBe(
      [
        `import { Button, type ButtonProps } from "${ROOT}/primitives/button";`,
        `import { DataTable } from "${ROOT}/table";`,
        `import { Card as UiCard } from "${ROOT}/primitives/card";`,
        `import { useAsyncData } from "${ROOT}/data";`,
        "",
        "export const x = 1;",
        "",
      ].join("\n"),
    );
  });

  it("import type 整条保持 type-only;引号 / 分号 / 括号内空格沿用原写法", () => {
    const source = `import type { ButtonProps, CardProps } from '${ROOT}'\nimport {Button} from '${ROOT}'\n`;
    expect(run(source).after).toBe(
      `import type { ButtonProps } from '${ROOT}/primitives/button'\nimport type { CardProps } from '${ROOT}/primitives/card'\nimport {Button} from '${ROOT}/primitives/button'\n`,
    );
  });

  it("未知名字(根入口独有 / 种类不一致)留在根入口并给出说明;全是未知则文件不变", () => {
    const mixed = run(`import { Button, EasyUIProvider, Dup } from "${ROOT}";\n`);
    expect(mixed.after).toBe(`import { EasyUIProvider, Dup } from "${ROOT}";\nimport { Button } from "${ROOT}/primitives/button";\n`);
    expect(messages(mixed).filter((message) => message.includes("没有对应的子路径入口"))).toHaveLength(2);
    const unknown = run(`import { EasyUIProvider } from "${ROOT}";\n`);
    expect(unknown.edits).toBe(0);
    expect(unknown.after).toBe(unknown.before);
    expect(unknown.notes[0]).toMatchObject({ kind: "skip", line: 1 });
  });

  it("多行 import 保持多行与尾逗号;同一文件的多条根 import 合并同一子路径(type-only 与值分开),空了的整行删除", () => {
    const source = [
      `import {`,
      `  Button,`,
      `  type CardProps,`,
      `  EasyUIProvider,`,
      `} from "${ROOT}";`,
      `import { buttonClasses, Card } from "${ROOT}";`,
      `import type { ButtonProps } from "${ROOT}";`,
      `const y = 2;`,
      ``,
    ].join("\n");
    expect(run(source).after).toBe(
      [
        `import {`,
        `  EasyUIProvider,`,
        `} from "${ROOT}";`,
        `import {`,
        `  Button,`,
        `  buttonClasses,`,
        `} from "${ROOT}/primitives/button";`,
        `import {`,
        `  type CardProps,`,
        `  Card,`,
        `} from "${ROOT}/primitives/card";`,
        `import type { ButtonProps } from "${ROOT}/primitives/button";`,
        `const y = 2;`,
        ``,
      ].join("\n"),
    );
  });

});

describe("subpath-imports:合并、格式与不动的写法", () => {
  it("后一条根 import 的名字全并入前一条的同子路径分组时,整行删除", () => {
    const source = `import { Button } from "${ROOT}";\nimport { buttonClasses } from "${ROOT}";\nconst z = 1;\n`;
    expect(run(source).after).toBe(`import { Button, buttonClasses } from "${ROOT}/primitives/button";\nconst z = 1;\n`);
  });

  it("多行 import 拆分后每条仍是多行;缩进沿用", () => {
    const multi = [`import {`, `    Button,`, `    Field,`, `} from "${ROOT}";`, ``].join("\n");
    expect(run(multi).after).toBe(
      [`import {`, `    Button,`, `} from "${ROOT}/primitives/button";`, `import {`, `    Field,`, `} from "${ROOT}/primitives";`, ``].join("\n"),
    );
  });

  it("过长的单行拆分结果改写成多行", () => {
    const names = ["Button", "buttonClasses", "ButtonProps"];
    const aliases = names.map((name, index) => `${name} as ${name}Aliased${"X".repeat(30)}${index}`);
    const output = run(`import { ${aliases.join(", ")} } from "${ROOT}";\n`).after;
    expect(output.startsWith(`import {\n  ${aliases[0]},\n`)).toBe(true);
    expect(output.trimEnd().endsWith(`} from "${ROOT}/primitives/button";`)).toBe(true);
  });

  it("已是子路径的 import、副作用 import、export * from、export { } from 原样不动", () => {
    const source = [
      `import { Button } from "${ROOT}/primitives/button";`,
      `import "${ROOT}";`,
      `export * from "${ROOT}";`,
      `export { Card } from "${ROOT}";`,
      ``,
    ].join("\n");
    const outcome = run(source);
    expect(outcome.edits).toBe(0);
    expect(outcome.after).toBe(source);
  });

  it("默认导入 / 命名空间导入 / 带注释的 import 不改并说明;注释和其余代码原样保留", () => {
    const source = [
      `// 头部注释`,
      `import * as Ui from "${ROOT}";`,
      `import {`,
      `  Button, // 主按钮`,
      `  Card,`,
      `} from "${ROOT}";`,
      `import { Field } from "${ROOT}"; // 行尾注释`,
      ``,
    ].join("\n");
    const outcome = run(source);
    expect(outcome.after).toBe(
      source.replace(`import { Field } from "${ROOT}";`, `import { Field } from "${ROOT}/primitives";`),
    );
    expect(messages(outcome).some((message) => message.includes("命名空间"))).toBe(true);
    expect(messages(outcome).some((message) => message.includes("注释"))).toBe(true);
  });

  it("幂等:第二次没有改动;CRLF 换行沿用", () => {
    const first = run(`import { Button, DataTable } from "${ROOT}";\n`);
    expect(run(first.after).edits).toBe(0);
    const crlf = run(`import { Button, DataTable } from "${ROOT}";\r\nconst a = 1;\r\n`).after;
    expect(crlf).toBe(`import { Button } from "${ROOT}/primitives/button";\r\nimport { DataTable } from "${ROOT}/table";\r\nconst a = 1;\r\n`);
  });

  it("缺 api-surface.json 时抛 UsageError 并给出修法;没有根入口 import 的文件不触发", () => {
    const none = () => null;
    expect(() => run(`import { Button } from "${ROOT}";\n`, none)).toThrow(UsageError);
    expect(() => run(`import { Button } from "${ROOT}";\n`, none)).toThrow(/0\.12\.0/);
    expect(run(`import { Button } from "${ROOT}/primitives/button";\n`, none).edits).toBe(0);
  });
});

describe("真实 api-surface.json:根入口独有的名字落在 ./core", () => {
  const read = (rel) => ownPackageText(rel);

  it("Provider / hook / 文案工具改写到 @easy-enterprise/ui/core,有更窄子路径的(MotionPolicy)落到子路径", () => {
    const source = `import { EasyUIProvider, MotionPolicy, mergeLabels, type UiLocale, Button } from "${ROOT}";\n`;
    const outcome = run(source, read);
    expect(outcome.after).toBe(
      `import { EasyUIProvider, mergeLabels, type UiLocale } from "${ROOT}/core";\nimport { MotionPolicy } from "${ROOT}/motion-policy";\nimport { Button } from "${ROOT}/primitives/button";\n`,
    );
    expect(outcome.notes).toEqual([]);
  });
});

describe("根入口 mock 的警告", () => {
  const transform = findTransform("subpath-imports");

  it("vi.mock / jest.mock / doMock 裸根入口：每处一条注意并带行号，不改写 mock；子路径 mock 与别的包不报", () => {
    const source = [
      `import { vi } from "vitest";`,
      `vi.mock("${ROOT}", () => ({ Button: () => null }));`,
      `jest.doMock('${ROOT}');`,
      `vi.mock("${ROOT}/primitives/button");`,
      `vi.mock("other");`,
      ``,
    ].join("\n");
    const outcome = run(source);
    expect(outcome.after).toBe(source);
    expect(outcome.notes.map((note) => [note.kind, note.line])).toEqual([["info", 2], ["info", 3]]);
    expect(outcome.notes[0].message).toContain("子路径");
  });

  it("finish 汇总出文件清单；没有 mock 时不产生警告", () => {
    const mocked = run(`vi.mock("${ROOT}");\n`);
    const plain = run(`import { Button } from "${ROOT}";\n`);
    expect(transform.finish([{ file: "a.test.tsx", notes: mocked.notes }, { file: "b.tsx", notes: plain.notes }])).toEqual([
      expect.objectContaining({ code: "root-mock", files: ["a.test.tsx"] }),
    ]);
    expect(transform.finish([{ file: "b.tsx", notes: plain.notes }])).toEqual([]);
  });
});
