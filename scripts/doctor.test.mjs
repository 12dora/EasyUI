/**
 * `easyui-doctor` 核心单测:内存文件系统 + 标准多应用工作区夹具,
 * 金样全绿,每个失败项 / 警告项各一个反例。CLI 的退出码见 doctor.cli.test.mjs。
 */
import { describe, expect, it } from "vitest";

import { ROOT, goodHost, memoryFs, patchJson, withChanges } from "./__fixtures__/doctor-host.mjs";
import {
  UsageError,
  formatReport,
  parseArgs,
  resolveFrontendRoot,
  runDoctor,
  scopedFs,
  selectApps,
  toJson,
} from "./doctor-core.mjs";
import { arrayValue, hasStringLiteral, stripCssComments, stripJsComments, yamlList } from "./doctor-util.mjs";

function diagnose(files, app = null) {
  return runDoctor({ fs: scopedFs(memoryFs(files), ROOT), app });
}

/** 某个检查项的结果(同 id 多条时取第一个不通过的,否则第一条)。 */
function pick(report, id) {
  const all = report.checks.filter((check) => check.id === id);
  return all.find((check) => check.status !== "pass") ?? all[0];
}

function expectFail(files, id, detail) {
  const report = diagnose(files);
  const check = pick(report, id);
  expect(check?.status, `${id}: ${check?.detail}`).toBe("fail");
  expect(report.ok).toBe(false);
  if (detail) expect(check?.detail).toContain(detail);
  expect(check?.fix).not.toBe("");
}

describe("金样宿主", () => {
  it("全部通过或跳过,没有警告和失败", () => {
    const report = diagnose(goodHost());
    const bad = report.checks.filter((check) => check.status === "fail" || check.status === "warn");
    expect(bad).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.summary.pass).toBeGreaterThanOrEqual(10);
  });

  it("覆盖设计里的接入项", () => {
    const ids = new Set(diagnose(goodHost()).checks.map((check) => check.id));
    for (const id of [
      "release-age-exclude", "package-manager", "vendor-dependency", "vendor-single-version", "transpile-packages",
      "tailwind-source", "layers-css-first", "vitest-inline", "vitest-preset", "dockerfile-vendor-first", "dockerignore-vendor", "legacy-submodule-refs",
    ]) expect(ids.has(id), id).toBe(true);
  });
});

describe("pnpm 配置", () => {
  it("缺 minimumReleaseAgeExclude / 名单没有本包 / 没有 workspace 文件都失败", () => {
    expectFail(withChanges({ "pnpm-workspace.yaml": 'packages:\n  - "."\n' }), "release-age-exclude", "缺少");
    expectFail(withChanges({ "pnpm-workspace.yaml": 'minimumReleaseAgeExclude:\n  - "other"\n' }), "release-age-exclude", "没有");
    expectFail(withChanges({ "pnpm-workspace.yaml": null }), "release-age-exclude");
  });

  it("流式写法和单引号也认;注释里写的不算", () => {
    const flow = diagnose(withChanges({ "pnpm-workspace.yaml": "minimumReleaseAgeExclude: ['@easy-enterprise/ui', other]\n" }));
    expect(pick(flow, "release-age-exclude")?.status).toBe("pass");
    const commented = withChanges({ "pnpm-workspace.yaml": '# minimumReleaseAgeExclude:\n#   - "@easy-enterprise/ui"\n' });
    expectFail(commented, "release-age-exclude");
  });

  it("packageManager 缺失或不是精确版本失败", () => {
    expectFail(withChanges({ "package.json": "{}" }), "package-manager", "缺少");
    expectFail(withChanges({ "package.json": '{"packageManager":"pnpm@^11"}' }), "package-manager", "精确");
  });
});

describe("vendor tgz 依赖", () => {
  const dep = (value) => (files) => patchJson(files, "apps/web/package.json", (pkg) => ({ ...pkg, dependencies: { ...pkg.dependencies, "@easy-enterprise/ui": value } }));

  it("workspace:* 失败", () => expectFail(dep("workspace:*")(goodHost()), "vendor-dependency", "workspace:*"));

  it("tgz 不存在失败", () => {
    const files = withChanges({ "vendor/easy-enterprise-ui-0.6.1.tgz": null, "vendor/easy-enterprise-ui-0.6.0.tgz": "x" });
    expectFail(files, "vendor-dependency", "不存在");
  });

  it("路径层数不对(解析到 apps/vendor)失败", () => {
    expectFail(dep("file:../vendor/easy-enterprise-ui-0.6.1.tgz")(goodHost()), "vendor-dependency", "vendor/");
  });

  it("vendor/ 里有两个 tgz 或一个都没有失败", () => {
    expectFail(withChanges({ "vendor/easy-enterprise-ui-0.6.0.tgz": "old" }), "vendor-single-version", "2 个");
    expectFail(withChanges({ "vendor/easy-enterprise-ui-0.6.1.tgz": null }), "vendor-single-version", "没有");
  });

  it("已安装版本和 tgz 不一致只警告,一致则通过", () => {
    const stale = withChanges({ "apps/web/node_modules/@easy-enterprise/ui/package.json": '{"version":"0.5.0"}' });
    const report = diagnose(stale);
    expect(pick(report, "vendor-installed-version")?.status).toBe("warn");
    expect(report.ok).toBe(true);
    const fresh = withChanges({ "apps/web/node_modules/@easy-enterprise/ui/package.json": '{"version":"0.6.1"}' });
    expect(pick(diagnose(fresh), "vendor-installed-version")?.status).toBe("pass");
  });

  it("frontend 根本身也是应用时(多应用工作区主应用形态)两处依赖都要查", () => {
    const rootPackage = JSON.stringify({ packageManager: "pnpm@11.2.2", dependencies: { "@easy-enterprise/ui": "file:./vendor/easy-enterprise-ui-0.6.1.tgz" } });
    const both = diagnose(withChanges({ "package.json": rootPackage }));
    expect(both.checks.filter((check) => check.id === "vendor-dependency")).toHaveLength(2);
    expect(both.ok).toBe(true);
    const stale = rootPackage.replace("file:./vendor/easy-enterprise-ui-0.6.1.tgz", "workspace:*");
    expect(pick(diagnose(withChanges({ "package.json": stale })), "vendor-dependency")?.file).toBe("package.json");
  });
});

describe("Tailwind @source 与 layers.css", () => {
  const css = (body) => withChanges({ "apps/web/app/globals.css": body });

  it("@source 仍指向 packages/easy-enterprise 失败", () => {
    expectFail(css('@import "@easy-enterprise/ui/layers.css";\n@source "../../../packages/easy-enterprise/src";\n'), "tailwind-source", "packages/easy-enterprise");
  });

  it("@source 层数不对或缺失失败;注释里的不算", () => {
    expectFail(css('@source "../../node_modules/@easy-enterprise/ui/src";\n'), "tailwind-source", "解析到");
    expectFail(css('/* @source "../node_modules/@easy-enterprise/ui/src" */\n'), "tailwind-source", "缺少");
  });

  it("单引号、无分号、frontend 根的 node_modules 都认", () => {
    const ok = diagnose(css("@import '@easy-enterprise/ui/layers.css'\n@source '../../../node_modules/@easy-enterprise/ui/src'\n"));
    expect(pick(ok, "tailwind-source")?.status).toBe("pass");
  });

  it("没有 layers.css 失败", () => expectFail(css('@import "tailwindcss";\n@source "../node_modules/@easy-enterprise/ui/src";\n'), "layers-css-first", "没有"));

  it("layers.css 排在 tailwindcss 之后失败", () => {
    const files = css('@import "tailwindcss";\n@import "@easy-enterprise/ui/layers.css";\n@source "../node_modules/@easy-enterprise/ui/src";\n');
    expectFail(files, "layers-css-first", "排在它后面");
  });

  it("前面只有注释时通过(金样第 1 行就是注释)", () => {
    expect(pick(diagnose(goodHost()), "layers-css-first")?.status).toBe("pass");
  });

  it("找不到 globals.css 时跳过", () => {
    const report = diagnose(withChanges({ "apps/web/app/globals.css": null }));
    expect(pick(report, "layers-css-first")?.status).toBe("skip");
    expect(pick(report, "tailwind-source")?.status).toBe("skip");
  });
});

describe("vitest inline", () => {
  const config = (inline) => withChanges({ "apps/web/vitest.config.ts": `export default { esbuild: { jsx: "automatic" }, test: { server: { deps: { ${inline} } } } };` });

  it("没有 inline 失败", () => expectFail(withChanges({ "apps/web/vitest.config.ts": 'export default { esbuild: { jsx: "automatic" } };' }), "vitest-inline", "缺少"));

  it("inline 里只有别的包(正则项)失败", () => {
    expectFail(config("inline: [/framer-motion/, /[a-z]+-ui/, 'motion']"), "vitest-inline", "没有");
  });

  it("多行数组、带正则项、inline: true 都通过", () => {
    const multi = config('inline: [\n    /motion/,\n    "@easy-enterprise/ui", // tgz 是源码\n  ]');
    expect(pick(diagnose(multi), "vitest-inline")?.status).toBe("pass");
    expect(pick(diagnose(config("inline: true")), "vitest-inline")?.status).toBe("pass");
  });

  it("注释里写的不算", () => expectFail(config('/* inline: ["@easy-enterprise/ui"] */ inline: []'), "vitest-inline"));

  it("有 vitest 脚本却没有配置失败;完全没有 vitest 则跳过", () => {
    expectFail(withChanges({ "apps/web/vitest.config.ts": null }), "vitest-inline", "没有 vitest.config");
    const none = patchJson(withChanges({ "apps/web/vitest.config.ts": null }), "apps/web/package.json", (pkg) => ({ ...pkg, scripts: {}, devDependencies: {} }));
    expect(pick(diagnose(none), "vitest-inline")?.status).toBe("skip");
  });
});

describe("Dockerfile 与 .dockerignore", () => {
  const docker = (body) => withChanges({ "apps/web/Dockerfile": body });

  it("pnpm install 在 COPY vendor 之前失败", () => {
    expectFail(docker("FROM node\nCOPY package.json ./\nRUN pnpm install\nCOPY vendor ./vendor\n"), "dockerfile-vendor-first", "没有 COPY vendor");
  });

  it("安装依赖但没有 COPY vendor 失败;注释里的 COPY 不算", () => {
    expectFail(docker("FROM node\n# COPY vendor ./vendor\nRUN pnpm install\n"), "dockerfile-vendor-first", "没有 COPY vendor");
  });

  it("COPY . . 先于安装也算带上了 vendor;没有 Dockerfile 则跳过", () => {
    expect(pick(diagnose(docker("FROM node\nCOPY . .\nRUN npm ci\n")), "dockerfile-vendor-first")?.status).toBe("pass");
    expect(pick(diagnose(docker("")), "dockerfile-vendor-first")?.status).toBe("skip");
    expect(pick(diagnose(withChanges({ "apps/web/Dockerfile": null })), "dockerfile-vendor-first")?.status).toBe("skip");
  });

  it(".dockerignore 排除 vendor 失败;后面有 !vendor 则通过", () => {
    expectFail(withChanges({ ".dockerignore": "node_modules\nvendor/\n" }), "dockerignore-vendor", "排除了 vendor");
    expectFail(withChanges({ "apps/web/Dockerfile.dockerignore": "**/vendor/**\n" }), "dockerignore-vendor");
    expect(pick(diagnose(withChanges({ ".dockerignore": "vendor\n!vendor\n" })), "dockerignore-vendor")?.status).toBe("pass");
    expect(pick(diagnose(withChanges({ ".dockerignore": "# vendor/\nnode_modules\n" })), "dockerignore-vendor")?.status).toBe("pass");
  });
});

describe("transpilePackages 与残留", () => {
  it("next.config 缺 transpilePackages 或没有本包失败", () => {
    expectFail(withChanges({ "apps/web/next.config.ts": "export default {};" }), "transpile-packages", "缺少");
    expectFail(withChanges({ "apps/web/next.config.ts": 'export default { transpilePackages: ["other"] };' }), "transpile-packages", "没有");
    expect(pick(diagnose(withChanges({ "apps/web/next.config.ts": null })), "transpile-packages")?.status).toBe("skip");
  });

  it("submodule 残留:根脚本 ui:test、tsconfig 别名、vitest alias、Docker COPY 都被点名", () => {
    const files = withChanges({
      "package.json": '{"packageManager":"pnpm@11.2.2","scripts":{"ui:test":"pnpm --dir packages/easy-enterprise test"}}',
      "apps/web/tsconfig.json": '{"compilerOptions":{"paths":{"@easy-ui/*":["../../packages/easy-enterprise/src/*"]}}}',
      "apps/web/vitest.config.ts": vitestConfig(),
      "apps/web/Dockerfile": "FROM node\nCOPY packages/easy-enterprise/package.json ./\nCOPY vendor ./vendor\nRUN pnpm install\n",
    });
    const check = pick(diagnose(files), "legacy-submodule-refs");
    expect(check?.status).toBe("fail");
    for (const mark of ["package.json:1 ui:test", "tsconfig.json:1 @easy-ui", "vitest.config.ts", "Dockerfile:2 packages/easy-enterprise"]) {
      expect(check?.detail, mark).toContain(mark);
    }
  });

  it("残留只出现在注释里不算", () => {
    const files = withChanges({ "apps/web/vitest.config.ts": `// 旧写法:packages/easy-enterprise\n${vitestConfig(false)}` });
    expect(pick(diagnose(files), "legacy-submodule-refs")?.status).toBe("pass");
  });

  it("命中很多处时只列前几条并给总数", () => {
    const lock = Array.from({ length: 9 }, () => "link:../x/easy-enterprise").join("\n");
    const check = pick(diagnose(withChanges({ "pnpm-lock.yaml": lock })), "legacy-submodule-refs");
    expect(check?.detail).toContain("等 9 处");
  });
});

function vitestConfig(withAlias = true) {
  const alias = withAlias ? 'resolve: { alias: { "@easy-enterprise/ui": "../../packages/easy-enterprise/src" } },' : "";
  return `export default { esbuild: { jsx: "automatic" }, ${alias} test: { server: { deps: { inline: ["@easy-enterprise/ui"] } } } };`;
}

describe("警告级(不影响退出码)", () => {
  const warnOnly = (files, id) => {
    const report = diagnose(files);
    expect(pick(report, id)?.status, id).toBe("warn");
    expect(report.ok).toBe(true);
    return pick(report, id);
  };

  it("宿主还留着 happy-dom Animation.cancel 补丁:提示库已内置、可删除", () => {
    const patch = "const cancel = Animation.prototype.cancel;\nAnimation.prototype.cancel = function patchedCancel() {};\n";
    const files = withChanges({
      "apps/web/vitest.setup.ts": patch,
      "apps/web/vitest.config.ts": goodHost()["apps/web/vitest.config.ts"]?.replace("test: {", 'test: {\n    setupFiles: ["./vitest.setup.ts"],'),
    });
    const check = warnOnly(files, "happy-dom-cancel-patch");
    expect(check?.detail).toContain("库已内置");
    expect(check?.file).toBe("apps/web/vitest.setup.ts");
  });

  it("setupFiles 里是别的内容不报", () => {
    const files = withChanges({
      "apps/web/vitest.setup.ts": "import '@testing-library/jest-dom';\n",
      "apps/web/vitest.config.ts": goodHost()["apps/web/vitest.config.ts"]?.replace("test: {", 'test: {\n    setupFiles: ["./vitest.setup.ts"],'),
    });
    expect(pick(diagnose(files), "happy-dom-cancel-patch")?.status).toBe("pass");
  });

  it("smells 接线缺失、esbuild.jsx 缺失、旧 vi.mock 路径各一条警告", () => {
    warnOnly(withChanges({ "apps/web/eslint.smells.config.mjs": "export default [];\n" }), "smells-wiring");
    warnOnly(withChanges({ "apps/web/vitest.config.ts": goodHost()["apps/web/vitest.config.ts"]?.replace('esbuild: { jsx: "automatic" },', "") }), "vitest-esbuild-jsx");
    const mock = withChanges({ "apps/web/components/old.test.tsx": 'vi.mock("../../../packages/easy-enterprise/src/shell/Sidebar");' });
    expect(warnOnly(mock, "legacy-test-mocks")?.detail).toContain("old.test.tsx");
  });
});

describe("应用选择", () => {
  const second = (files) => withChanges({ "apps/other/package.json": JSON.stringify({ dependencies: { "@easy-enterprise/ui": "workspace:*" } }) }, files);

  it("默认检查所有声明了本包的应用", () => {
    const report = diagnose(second(goodHost()));
    expect(report.checks.filter((check) => check.id === "vendor-dependency")).toHaveLength(2);
    expect(report.ok).toBe(false);
  });

  it("--app 只看指定应用:apps/ 下的目录名或相对路径,忽略 apps/other", () => {
    for (const name of ["web", "apps/web", "./apps/web/"]) {
      const report = diagnose(second(goodHost()), name);
      expect(report.ok, name).toBe(true);
      expect(report.checks.some((check) => check.file.startsWith("apps/other"))).toBe(false);
    }
  });

  it("--app 指到不存在的应用抛 UsageError,并列出可选项", () => {
    expect(() => diagnose(goodHost(), "ghost")).toThrow(UsageError);
    expect(() => selectApps([{ dir: "apps/web" }], "ghost")).toThrow(/apps\/web/);
  });

  it("没有任何应用声明本包时给出明确失败", () => {
    const files = withChanges({ "apps/web/package.json": "{}" });
    const report = diagnose(files);
    expect(pick(report, "apps-found")?.status).toBe("fail");
    expect(report.ok).toBe(false);
  });
});

describe("参数与定位", () => {
  it("parseArgs:默认值与各开关", () => {
    expect(parseArgs([], "/x")).toEqual({ cwd: "/x", app: null, json: false, suggest: false, rules: false, help: false });
    expect(parseArgs(["--cwd", "frontend", "--app", "web", "--json"], "/x")).toEqual({ cwd: "frontend", app: "web", json: true, suggest: false, rules: false, help: false });
    expect(parseArgs(["-h"], "/x").help).toBe(true);
  });

  it("缺值 / 未知参数 / 重复 --app 抛 UsageError", () => {
    expect(() => parseArgs(["--cwd"])).toThrow(/缺少参数值/);
    expect(() => parseArgs(["--app", "--json"])).toThrow(/缺少参数值/);
    expect(() => parseArgs(["--bogus"])).toThrow(/未知参数/);
    expect(() => parseArgs(["--app", "a", "--app", "b"])).toThrow(/只能给一次/);
  });

  it("resolveFrontendRoot:frontend 根、仓库根、子目录、没有都能处理", () => {
    const fs = memoryFs(goodHost());
    expect(resolveFrontendRoot(ROOT, fs)).toBe(ROOT);
    expect(resolveFrontendRoot("/host", fs)).toBe(ROOT);
    expect(resolveFrontendRoot(`${ROOT}/apps/web/app`, fs)).toBe(ROOT);
    expect(resolveFrontendRoot("/elsewhere", fs)).toBeNull();
    expect(resolveFrontendRoot(ROOT, memoryFs(withChanges({ "pnpm-workspace.yaml": null })))).toBeNull();
  });
});

describe("报告输出", () => {
  it("人读格式:状态标签、id、路径、详情,失败后缩进一行修复,末尾汇总", () => {
    const report = diagnose(withChanges({ "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n' }));
    const text = formatReport({ report, root: ROOT });
    expect(text).toContain("[失败] release-age-exclude pnpm-workspace.yaml: 缺少 minimumReleaseAgeExclude");
    expect(text).toMatch(/\n {4}修复:在 pnpm-workspace\.yaml 加/);
    expect(text).toContain("[通过] package-manager package.json:");
    expect(text).toMatch(/共 \d+ 项:通过 \d+,警告 0,失败 1,跳过 \d+。存在失败项。$/);
  });

  it("--json 结构:ok / root / summary / checks[{ id, status, file, detail, fix }]", () => {
    const report = diagnose(goodHost());
    const json = toJson({ report, root: ROOT });
    expect(json.ok).toBe(true);
    expect(json.root).toBe(ROOT);
    expect(Object.keys(json.checks[0] ?? {}).sort()).toEqual(["detail", "file", "fix", "id", "status"]);
  });
});

describe("文本工具", () => {
  it("stripJsComments 保留字符串里的 // 和换行", () => {
    const code = 'const url = "http://x"; // 注释\n/* a\nb */ const n = 1;';
    const out = stripJsComments(code);
    expect(out).toContain('"http://x"');
    expect(out).not.toContain("注释");
    expect(out.split("\n")).toHaveLength(code.split("\n").length);
  });

  it("stripCssComments 去块注释并保持行数", () => {
    expect(stripCssComments("/* a\nb */\n@import 'x';").split("\n")).toHaveLength(3);
  });

  it("arrayValue 配平括号,正则里的 ] 不会截断", () => {
    const code = 'inline: [/[a-z]+/, "@easy-enterprise/ui"], other: 1';
    expect(hasStringLiteral(arrayValue(code, "inline"), "@easy-enterprise/ui")).toBe(true);
    expect(arrayValue("nothing: 1", "inline")).toBeNull();
  });

  it("yamlList 支持块序列与流式,键缺失返回 null", () => {
    expect(yamlList("a:\n  - x\n  - 'y'\nb: 1", "a")).toEqual(["x", "y"]);
    expect(yamlList("a: [x, \"y\"]", "a")).toEqual(["x", "y"]);
    expect(yamlList("b: 1", "a")).toBeNull();
  });
});
