/**
 * 测试辅助:从入口源文件静态解析「运行时依赖闭包」(`import type` / `export type` 与动态 `import()` 不计),
 * 并收集对 bare 包(如 `motion/react`)的静态引用。用于守住入口不把重模块拉进宿主同步包。
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

const STATEMENT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?[^;]*?\sfrom\s+"([^"]+)"|(?:^|\n)\s*import\s+"([^"]+)"/g;

export interface PackageImport {
  file: string;
  specifier: string;
  /** 语句原文(含命名导入),便于断言具体符号。 */
  statement: string;
}

export interface ImportClosure {
  /** 相对仓库根的文件路径(`/` 分隔)。 */
  files: string[];
  packageImports: PackageImport[];
}

function resolveRelative(from: string, specifier: string): string | null {
  const base = path.resolve(path.dirname(from), specifier);
  return [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx"), base].find((file) => /\.tsx?$/.test(file) && existsSync(file)) ?? null;
}

const rel = (file: string): string => path.relative(REPO_ROOT, file).split(path.sep).join("/");

/** `entry` 为相对仓库根的路径,如 `src/shell/index.ts`。 */
export function importClosure(entry: string): ImportClosure {
  const seen = new Set<string>();
  const packageImports: PackageImport[] = [];
  const visit = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const match of readFileSync(file, "utf8").matchAll(STATEMENT)) {
      if (match[1]) continue;
      const specifier = (match[2] ?? match[3])!;
      if (!specifier.startsWith(".")) {
        packageImports.push({ file: rel(file), specifier, statement: match[0].trim() });
        continue;
      }
      const next = resolveRelative(file, specifier);
      if (next) visit(next);
    }
  };
  visit(path.resolve(REPO_ROOT, entry));
  return { files: [...seen].map(rel), packageImports };
}
