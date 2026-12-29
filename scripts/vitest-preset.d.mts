/**
 * `@easy-enterprise/ui/vitest` 的类型声明(实现与使用规则见 vitest-preset.mjs)。
 * 不依赖 vite / vitest 的类型:返回值结构上满足 `mergeConfig` 的参数即可。
 */

/** 一条 vite 别名。 */
export interface EasyUiVitestAlias {
  find: RegExp;
  replacement: string;
}

/** 一组预打包配置(vitest `deps.optimizer.<web|client|ssr>`)。 */
export interface EasyUiVitestOptimizer {
  enabled: true;
  include: string[];
  esbuildOptions: { mainFields: string[]; conditions: string[] };
}

export interface EasyUiVitestPresetOptions {
  /** 应用目录(含 package.json,从这里解析 antd 与 vitest);缺省 `process.cwd()`。 */
  root?: string | URL;
  /** 追加预打包的说明符:不能是本包,也不能是测试里 `vi.mock` 的包。 */
  extraPrebundle?: string[];
}

/**
 * 交给 `mergeConfig` 的配置片段:只有 `test`(别名在 `test.alias`,vitest 自己并进 `resolve.alias`);
 * `deps.optimizer` 的键按宿主 vitest 版本取 `web`(3.x)或 `client`(4.x)。不在 vitest 下运行时为 `{}`。
 */
export interface EasyUiVitestPresetConfig {
  test?: {
    alias: EasyUiVitestAlias[];
    server: { deps: { inline: string[] } };
    deps: { optimizer: Record<string, EasyUiVitestOptimizer> };
  };
}

/** vitest 4 的最低版本。 */
export declare const MIN_VITEST_4: string;
/** 整组预打包的说明符。 */
export declare const PREBUNDLE: readonly string[];

/** 宿主 vitest 配置片段:inline 本包、antd 技术栈按 ESM 入口整组预打包。`process.env.VITEST` 未设时返回 `{}`;vitest 版本不支持或依赖缺文件时抛错。 */
export declare function easyUiVitestPreset(options?: EasyUiVitestPresetOptions): EasyUiVitestPresetConfig;
/** vitest 版本 → `deps.optimizer` 的键(`web` / `client`);不支持的版本抛错。 */
export declare function optimizerKeyFor(version: string): "web" | "client";
