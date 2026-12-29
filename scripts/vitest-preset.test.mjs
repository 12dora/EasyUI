/**
 * `@easy-enterprise/ui/vitest`(scripts/vitest-preset.mjs)的单测:只读包目录、不起 vitest。
 * 合成宿主放在临时目录(假 vitest / antd 依赖树),版本键与缺文件报错都用它;别名指向真实文件用本仓安装的 antd 验证。
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { MIN_VITEST_4, PREBUNDLE, easyUiVitestPreset, optimizerKeyFor } from "./vitest-preset.mjs";

const REPO = path.resolve(import.meta.dirname, "..");
const made = [];

function write(root, rel, text = "export {};\n") {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** 临时宿主:vitest 版本可选,antd 依赖树齐全;skip 里的文件不写。 */
function fakeHost(vitest, skip = []) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-vitest-preset-"));
  made.push(root);
  const files = {
    "package.json": "{}",
    "node_modules/antd/package.json": "{}",
    "node_modules/antd/es/index.js": undefined,
    "node_modules/antd/es/locale/zh_CN.js": undefined,
    "node_modules/antd/es/locale/en_US.js": undefined,
    "node_modules/@ant-design/cssinjs/package.json": "{}",
    "node_modules/@ant-design/cssinjs/es/index.js": undefined,
    "node_modules/@rc-component/form/package.json": "{}",
    "node_modules/@rc-component/form/es/index.js": undefined,
    "node_modules/dayjs/package.json": JSON.stringify({ main: "dayjs.min.js" }),
    "node_modules/dayjs/dayjs.min.js": undefined,
    "node_modules/dayjs/locale/zh-cn.js": undefined,
    "node_modules/dayjs/locale/zh.js": undefined,
  };
  if (vitest) files["node_modules/vitest/package.json"] = JSON.stringify({ version: vitest });
  for (const [rel, text] of Object.entries(files)) if (!skip.includes(rel)) write(root, rel, text);
  return root;
}

afterEach(() => {
  for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("只在 vitest 下生效", () => {
  it("process.env.VITEST 未设(vite dev / build)时返回 {},不找 vitest、不解析 antd", () => {
    const saved = process.env.VITEST;
    delete process.env.VITEST;
    try {
      expect(easyUiVitestPreset({ root: fakeHost(null, ["node_modules/antd/package.json"]) })).toEqual({});
      expect(easyUiVitestPreset()).toEqual({});
    } finally {
      if (saved !== undefined) process.env.VITEST = saved;
    }
  });

  it("片段只写 test.*,不写顶层 resolve(别名由 vitest 并进 resolve.alias)", () => {
    expect(Object.keys(easyUiVitestPreset({ root: fakeHost("3.2.7") }))).toEqual(["test"]);
  });
});

describe("vitest 版本", () => {
  it("3.x 用 web,4.1.12 及以上用 client,4.1.12 以下与 3 以下抛错", () => {
    expect(optimizerKeyFor("3.2.7")).toBe("web");
    expect(optimizerKeyFor(MIN_VITEST_4)).toBe("client");
    expect(optimizerKeyFor("4.2.0-beta.1")).toBe("client");
    expect(optimizerKeyFor("5.0.0")).toBe("client");
    expect(() => optimizerKeyFor("4.1.8")).toThrow(/≥ 4\.1\.12,当前 4\.1\.8/);
    expect(() => optimizerKeyFor("4.0.14")).toThrow(/4\.1\.12/);
    expect(() => optimizerKeyFor("2.1.9")).toThrow(/≥ 3/);
  });

  it("按宿主装的 vitest 取预打包键,web/client 与 ssr 用同一份 include", () => {
    const v3 = easyUiVitestPreset({ root: fakeHost("3.2.7") }).test.deps.optimizer;
    expect(Object.keys(v3).sort()).toEqual(["ssr", "web"]);
    const v4 = easyUiVitestPreset({ root: fakeHost("4.1.12") }).test.deps.optimizer;
    expect(Object.keys(v4).sort()).toEqual(["client", "ssr"]);
    expect(v4.client?.include).toEqual(v4.ssr?.include);
    expect(v4.client?.include).not.toBe(v4.ssr?.include);
    expect(v4.client).toMatchObject({ enabled: true, esbuildOptions: { mainFields: ["module", "main"], conditions: ["module", "import", "default"] } });
  });

  it("没装 vitest 或版本过低时抛错", () => {
    expect(() => easyUiVitestPreset({ root: fakeHost(null) })).toThrow(/找不到 vitest/);
    expect(() => easyUiVitestPreset({ root: fakeHost("4.1.8") })).toThrow(/4\.1\.12/);
  });
});

describe("预打包集合与 inline", () => {
  it("包含 antd 技术栈与 EasyUI 运行时引入的语言包;inline 本包", () => {
    const config = easyUiVitestPreset({ root: fakeHost("3.2.7") });
    for (const name of ["antd", "antd/locale/zh_CN", "antd/locale/en_US", "@ant-design/cssinjs", "@rc-component/form", "dayjs", "dayjs/locale/zh-cn", "dayjs/locale/zh", "react-dom", "react-dom/client"]) {
      expect(PREBUNDLE).toContain(name);
    }
    expect(config.test.deps.optimizer.web?.include).toEqual(PREBUNDLE);
    expect(config.test.server.deps.inline).toEqual(["@easy-enterprise/ui"]);
    expect(PREBUNDLE.some((name) => name.startsWith("@easy-enterprise/"))).toBe(false);
  });

  it("extraPrebundle 追加并去重;本包与非字符串被拒", () => {
    const root = fakeHost("3.2.7");
    const include = easyUiVitestPreset({ root, extraPrebundle: ["dayjs/locale/ja", "antd"] }).test.deps.optimizer.web?.include;
    expect(include).toEqual([...PREBUNDLE, "dayjs/locale/ja"]);
    expect(() => easyUiVitestPreset({ root, extraPrebundle: ["@easy-enterprise/ui/antd"] })).toThrow(/必须 inline/);
    expect(() => easyUiVitestPreset({ root, extraPrebundle: "antd" })).toThrow(/字符串数组/);
  });
});

describe("别名", () => {
  it("本仓安装的 antd:每个别名目标都是存在的文件,语言包 / dayjs 子路径替换后也存在", () => {
    const config = easyUiVitestPreset({ root: REPO });
    expect(Object.keys(config)).toEqual(["test"]);
    const target = (specifier) => {
      const entry = config.test.alias.find((alias) => alias.find.test(specifier));
      return entry ? specifier.replace(entry.find, entry.replacement) : null;
    };
    for (const specifier of ["antd", "antd/locale/zh_CN", "antd/locale/en_US.js", "@ant-design/cssinjs", "@rc-component/form", "dayjs", "dayjs/locale/zh-cn", "dayjs/plugin/isoWeek"]) {
      const file = target(specifier);
      expect(file, specifier).not.toBeNull();
      expect(existsSync(file ?? ""), `${specifier} → ${file}`).toBe(true);
    }
    expect(target("antd")).toMatch(/[\\/]antd[\\/]es[\\/]index\.js$/);
    expect(target("@rc-component/form")).toMatch(/[\\/]es[\\/]index\.js$/);
    expect(target("antd/es/table")).toBeNull();
  });

  it("目标文件缺失时点名缺哪个", () => {
    expect(() => easyUiVitestPreset({ root: fakeHost("3.2.7", ["node_modules/@rc-component/form/es/index.js"]) })).toThrow(/@rc-component\/form 缺少 .*es[\\/]index\.js/);
    expect(() => easyUiVitestPreset({ root: fakeHost("3.2.7", ["node_modules/antd/es/locale/en_US.js"]) })).toThrow(/antd\/locale\/en_US 缺少/);
    expect(() => easyUiVitestPreset({ root: fakeHost("3.2.7", ["node_modules/antd/package.json"]) })).toThrow(/解析不到 antd/);
  });
});
