/**
 * `easyui-doctor --suggest` 的 `suggest-root-import` 检测器用例:与 `easyui-codemod subpath-imports` 共用同一个规划器。
 * 夹具宿主装了缩小的 api-surface.json(见 __fixtures__/subpath-surface.mjs);转换细节见 codemod.subpath-imports.test.mjs。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { PACKAGE_TEXT, SURFACE_TEXT } from "./__fixtures__/subpath-surface.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];
const ROOT_MODULE = "@easy-enterprise/ui";

function suggest(sources, { version = "0.12.0", surface = true } = {}) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: ROOT_MODULE, version, exports: JSON.parse(PACKAGE_TEXT).exports }) };
  if (surface) files[`${LIB_DIR}/api-surface.json`] = SURFACE_TEXT;
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: APPS });
}

const hits = (checks) => checks.filter((check) => check.id === "suggest-root-import" && check.status === "warn");

describe("suggest-root-import", () => {
  it("每个从裸根入口导入的文件一条警告:行号是第一条根 import,替换是子路径拆分,修法指向 codemod", () => {
    const code = [`import { Field } from "react";`, `import { Button, DataTable } from "${ROOT_MODULE}";`, `import type { CardProps } from "${ROOT_MODULE}";`].join("\n");
    const found = hits(suggest({ "a.tsx": code, "b.tsx": `import { Card } from "${ROOT_MODULE}";` }));
    expect(found.map((check) => [check.file, check.line])).toEqual([
      ["apps/web/a.tsx", 2],
      ["apps/web/b.tsx", 1],
    ]);
    expect(found[0]?.replacement).toBe(
      [`import { Button } from "${ROOT_MODULE}/primitives/button";`, `import { DataTable } from "${ROOT_MODULE}/table";`, `import type { CardProps } from "${ROOT_MODULE}/primitives/card";`].join("\n"),
    );
    expect(found[0]?.fix).toContain("easyui-codemod subpath-imports");
    expect(found[0]?.detail).toContain("3 个名字");
  });

  it("已是子路径的 import、只剩根入口独有名字、副作用 import、export * from 都不报", () => {
    const code = [
      `import { Button } from "${ROOT_MODULE}/primitives/button";`,
      `import { EasyUIProvider } from "${ROOT_MODULE}";`,
      `import "${ROOT_MODULE}";`,
      `export * from "${ROOT_MODULE}";`,
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }))).toEqual([]);
  });

  it("以已安装包的 api-surface.json 为准;库版本低于 0.12 只给一条 skip", () => {
    const code = `import { Field } from "${ROOT_MODULE}";`;
    expect(hits(suggest({ "a.tsx": code }))[0]?.replacement).toBe(`import { Field } from "${ROOT_MODULE}/primitives";`);
    const old = suggest({ "a.tsx": code }, { version: "0.11.0" });
    expect(hits(old)).toEqual([]);
    expect(old.find((check) => check.id === "suggest-root-import")?.status).toBe("skip");
  });

  it("已安装包没有 api-surface.json 时回退到 CLI 自己的包:真实的 Button 仍能拆到叶子入口", () => {
    const found = hits(suggest({ "a.tsx": `import { Button } from "${ROOT_MODULE}";` }, { surface: false }));
    expect(found).toHaveLength(1);
    expect(found[0]?.replacement).toBe(`import { Button } from "${ROOT_MODULE}/primitives/button";`);
  });
});
