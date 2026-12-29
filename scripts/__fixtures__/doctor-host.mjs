// easyui-doctor 测试夹具:一个按 docs/DISTRIBUTION.md 正确接入的标准多应用工作区夹具,
// 加上内存文件系统。不进 npm 包(package.json 的 files 只收 scripts/doctor*.mjs)。
import path from "node:path";

export const ROOT = "/host/frontend";

const WORKSPACE = `packages:
  - "."
  - "apps/*"

# EasyUI 以仓库内版本包分发,豁免发布时长校验。
minimumReleaseAgeExclude:
  - "@easy-enterprise/ui"
`;

const APP_PACKAGE = {
  name: "@example/web-app",
  scripts: {
    test: "vitest run",
    smells: "easyui-check-smells --config eslint.smells.config.mjs --targets app components --baseline .code-smells-baseline.json",
  },
  dependencies: { "@easy-enterprise/ui": "file:../../vendor/easy-enterprise-ui-0.6.1.tgz", next: "16.2.5" },
  devDependencies: { vitest: "^3.2.4" },
};

const GLOBALS_CSS = `/* 级联层顺序(必须在 tailwindcss 之前)。 */
@import "@easy-enterprise/ui/layers.css";
@import "tailwindcss";
@source "../node_modules/@easy-enterprise/ui/src";
@import "@easy-enterprise/ui/theme.css";
`;

const VITEST_CONFIG = `import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";
import { defineConfig, mergeConfig } from "vitest/config";
export default mergeConfig(easyUiVitestPreset({ root: import.meta.dirname }), defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    environment: "happy-dom",
  },
}));
`;

const DOCKERFILE = `FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY vendor ./vendor
COPY apps/web/package.json ./apps/web/package.json
RUN corepack enable pnpm && pnpm install --frozen-lockfile
`;

const NEXT_CONFIG = `export default {
  transpilePackages: ["@easy-enterprise/ui"],
};
`;

/** 正确接入的宿主文件表(相对 frontend 根的 POSIX 路径 → 内容)。 */
export function goodHost() {
  return {
    "pnpm-workspace.yaml": WORKSPACE,
    "package.json": JSON.stringify({ name: "host-frontend", private: true, packageManager: "pnpm@11.2.2" }),
    "vendor/easy-enterprise-ui-0.6.1.tgz": "tgz",
    "apps/web/package.json": JSON.stringify(APP_PACKAGE),
    "apps/web/next.config.ts": NEXT_CONFIG,
    "apps/web/app/globals.css": GLOBALS_CSS,
    "apps/web/vitest.config.ts": VITEST_CONFIG,
    "apps/web/eslint.smells.config.mjs": 'import smells from "@easy-enterprise/ui/eslint-smells";\nexport default [...smells];\n',
    "apps/web/Dockerfile": DOCKERFILE,
    "apps/web/tsconfig.json": JSON.stringify({ compilerOptions: { strict: true } }),
    "apps/web/components/web-shell.test.tsx": 'vi.mock("../node_modules/@easy-enterprise/ui/src/shell/Sidebar", () => ({}));\n',
  };
}

/** 复制文件表并改动:值为 null 的键被删除,其余覆盖 / 新增。 */
export function withChanges(changes, base = goodHost()) {
  const files = { ...base };
  for (const [name, content] of Object.entries(changes)) {
    if (content === null) delete files[name];
    else files[name] = content;
  }
  return files;
}

/** 改 JSON 文件的内容(patch 收到解析后的对象,返回新对象)。 */
export function patchJson(files, name, patch) {
  return { ...files, [name]: JSON.stringify(patch(JSON.parse(files[name] ?? "{}"))) };
}

/** 内存 FsLike:files 的键相对 root;目录名以 `/` 结尾,缺目录返回 []。 */
export function memoryFs(files, root = ROOT) {
  const entries = Object.keys(files).map((name) => path.posix.join(root, name));
  const normalize = (target) => path.posix.normalize(target).replace(/\/+$/, "");
  return {
    readFile: (target) => files[path.posix.relative(root, normalize(target))] ?? null,
    exists(target) {
      const full = normalize(target);
      return entries.some((entry) => entry === full || entry.startsWith(`${full}/`));
    },
    list(dir) {
      const prefix = `${normalize(dir)}/`;
      const names = new Set();
      for (const entry of entries.filter((item) => item.startsWith(prefix))) {
        const [head, ...rest] = entry.slice(prefix.length).split("/");
        names.add(rest.length > 0 ? `${head}/` : head);
      }
      return [...names].sort();
    },
  };
}

// ---------- EasyAuth 形态:pnpm 工作区与 Dockerfile 在仓库根,应用在 frontend/,vendor 在应用目录里 ----------

export const AUTH_ROOT = "/auth";

const AUTH_DOCKERFILE = `FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY pnpm-workspace.yaml pnpm-lock.yaml ./
COPY frontend/package.json ./frontend/package.json
COPY frontend/vendor ./frontend/vendor
RUN corepack enable pnpm && pnpm install --frozen-lockfile
COPY frontend/ ./frontend/

FROM python:3.12-slim AS runtime
RUN apt-get update && apt-get install -y curl
`;

const AUTH_VITE_CONFIG = `import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";
import { defineConfig, mergeConfig } from "vitest/config";
export default mergeConfig(easyUiVitestPreset({ root: import.meta.dirname }), defineConfig({
  esbuild: { jsx: "automatic" },
  test: { environment: "happy-dom" },
}));
`;

/** 正确接入的 EasyAuth 形态宿主(相对仓库根 = pnpm 工作区根)。 */
export function authHost() {
  return {
    "pnpm-workspace.yaml": 'packages:\n  - "frontend"\n\nminimumReleaseAgeExclude:\n  - "@easy-enterprise/ui"\n',
    "Dockerfile": AUTH_DOCKERFILE,
    ".dockerignore": "node_modules\n**/node_modules\nfrontend/test-results\n",
    "pyproject.toml": "[project]\nname = \"auth\"\n",
    "frontend/package.json": JSON.stringify({
      name: "@auth/frontend",
      packageManager: "pnpm@11.2.2",
      scripts: { test: "vitest run", doctor: "easyui-doctor", smells: "easyui-check-smells --config eslint.smells.config.mjs --targets src" },
      dependencies: { "@easy-enterprise/ui": "file:vendor/easy-enterprise-ui-0.6.1.tgz" },
      devDependencies: { vitest: "^3.2.4" },
    }),
    "frontend/vendor/easy-enterprise-ui-0.6.1.tgz": "tgz",
    "frontend/vite.config.ts": AUTH_VITE_CONFIG,
    "frontend/eslint.smells.config.mjs": 'import smells from "@easy-enterprise/ui/eslint-smells";\nexport default [...smells];\n',
    "frontend/src/styles/index.css": GLOBALS_CSS.replace('"../node_modules/', '"../../node_modules/'),
    "frontend/src/App.test.tsx": 'it("renders", () => {});\n',
  };
}
