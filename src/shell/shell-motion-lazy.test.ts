/**
 * 用户风险:同步代码只要静态引用 `motion/react`(桶文件),打包器就把 motion 的 layout + drag + projection
 * 特性(约 124 KiB)和共享模块一起放进宿主首包(即使只用了 `m`),而且拆不出去。
 * 外壳与宿主常用入口的静态依赖里不许出现任何 motion 包;JS 动效只在 `motion-runtime`,经动态 `import()` 加载。
 */
import { describe, expect, it } from "vitest";

import { importClosure } from "../import-closure.test-support";

/** EasyAuth 首屏入口(core / antd 提供者 / toaster / router / 外壳 / 基础部件 / enterprise)、根入口与统计卡数字(AnimatedNumber)。 */
const ENTRIES = [
  "src/core-entry.ts",
  "src/motion-policy.tsx",
  "src/antd/provider-zh.tsx",
  "src/antd/provider-en.tsx",
  "src/antd/easy-antd-config.tsx",
  "src/primitives/toaster.tsx",
  "src/router/index.ts",
  "src/shell/index.ts",
  "src/primitives/inline-notice.tsx",
  "src/primitives/button.tsx",
  "src/primitives/avatar.tsx",
  "src/primitives/status-badge.tsx",
  "src/primitives/page-state.tsx",
  "src/enterprise/index.ts",
  "src/index.ts",
  "src/primitives/index.ts",
  "src/primitives/stat-card.tsx",
  "src/primitives/animated-number.tsx",
] as const;

describe.each(ENTRIES)("%s 的同步依赖", (entry) => {
  const closure = importClosure(entry);

  it("不静态引用任何 motion 包", () => {
    const motionImports = closure.packageImports.filter(({ specifier }) => /^(motion|framer-motion|motion-dom)(\/|$)/.test(specifier));
    expect(motionImports.map(({ file, statement }) => `${file}: ${statement}`)).toEqual([]);
  });

  it("不把 motion-runtime 放进同步闭包", () => {
    expect(closure.files.filter((file) => file.endsWith("motion-runtime.tsx"))).toEqual([]);
  });
});

describe("motion-runtime 加载", () => {
  it("外壳经 motion-runtime-loader 的动态 import 取它(闭包里有 loader,没有 runtime)", () => {
    const closure = importClosure("src/shell/index.ts");
    expect(closure.files).toContain("src/motion-runtime-loader.ts");
    expect(closure.files).not.toContain("src/motion-runtime.tsx");
  });
});
