/**
 * `easyui-doctor` 的工作区布局用例:pnpm 工作区根 ≠ 应用目录(EasyAuth 形态:工作区与 Dockerfile 在仓库根,
 * 应用在 frontend/,vendor 在应用目录里),以及按 pnpm-workspace.yaml 的 packages 发现应用。
 */
import { describe, expect, it } from "vitest";

import { AUTH_ROOT, authHost, goodHost, memoryFs, patchJson, withChanges } from "./__fixtures__/doctor-host.mjs";
import { discoverApps, resolveFrontendRoot, runDoctor, scopedFs } from "./doctor-core.mjs";
import { main } from "./doctor.mjs";

const auth = (changes = {}) => withChanges(changes, authHost());

function diagnose(files, app = null) {
  return runDoctor({ fs: scopedFs(memoryFs(files, AUTH_ROOT), AUTH_ROOT), app });
}

function pick(report, id) {
  const all = report.checks.filter((check) => check.id === id);
  return all.find((check) => check.status !== "pass") ?? all[0];
}

function expectStatus(files, id, status, detail) {
  const check = pick(diagnose(files), id);
  expect(check?.status, `${id}: ${check?.detail}`).toBe(status);
  if (detail) expect(check?.detail).toContain(detail);
}

const dep = (value) => patchJson(authHost(), "frontend/package.json", (pkg) => ({ ...pkg, dependencies: { "@easy-enterprise/ui": value } }));

describe("EasyAuth 形态金样", () => {
  it("全部通过或跳过,路径带 frontend/ 前缀", () => {
    const report = diagnose(authHost());
    expect(report.checks.filter((check) => check.status === "fail" || check.status === "warn")).toEqual([]);
    expect(pick(report, "vendor-dependency")?.detail).toBe("指向 frontend/vendor/easy-enterprise-ui-0.6.1.tgz");
    expect(pick(report, "vendor-single-version")?.file).toBe("frontend/vendor");
    expect(pick(report, "package-manager")?.file).toBe("frontend/package.json");
    expect(pick(report, "dockerfile-vendor-first")?.detail).toContain("COPY frontend/vendor");
    expect(pick(report, "layers-css-first")?.file).toBe("frontend/src/styles/index.css");
  });

  it("从 frontend/ 或仓库根执行都定位到仓库根;--app frontend 可用", () => {
    const fs = memoryFs(authHost(), AUTH_ROOT);
    expect(resolveFrontendRoot(`${AUTH_ROOT}/frontend`, fs)).toBe(AUTH_ROOT);
    const out = [];
    expect(main([], { cwd: `${AUTH_ROOT}/frontend`, fs, write: (text) => out.push(text) })).toBe(0);
    expect(main(["--app", "frontend"], { cwd: AUTH_ROOT, fs, write: (text) => out.push(text) })).toBe(0);
    expect(out[0]).toContain("接入正常");
  });
});

describe("vendor 目录相对应用 package.json", () => {
  it("file:vendor/… 与 file:./vendor/… 等价", () => {
    expectStatus(dep("file:./vendor/easy-enterprise-ui-0.6.1.tgz"), "vendor-dependency", "pass");
  });

  it("tgz 放在工作区根的 vendor/ 也认(file:../vendor/…)", () => {
    const files = withChanges({ "frontend/vendor/easy-enterprise-ui-0.6.1.tgz": null, "vendor/easy-enterprise-ui-0.6.1.tgz": "tgz" }, dep("file:../vendor/easy-enterprise-ui-0.6.1.tgz"));
    const docker = { Dockerfile: authHost().Dockerfile.replace("COPY frontend/vendor ./frontend/vendor", "COPY vendor ./vendor") };
    const report = diagnose(withChanges(docker, files));
    expect(report.ok, JSON.stringify(report.checks.filter((check) => check.status === "fail"))).toBe(true);
    expect(pick(report, "vendor-single-version")?.file).toBe("vendor");
  });

  it("既不在工作区根也不在应用目录的 vendor 失败", () => {
    expectStatus(dep("file:../../vendor/easy-enterprise-ui-0.6.1.tgz"), "vendor-dependency", "fail", "应在 vendor/ 或 frontend/vendor/ 下");
  });

  it("应用 vendor 里有两个 tgz 失败,点名 frontend/vendor", () => {
    expectStatus(auth({ "frontend/vendor/easy-enterprise-ui-0.6.0.tgz": "old" }), "vendor-single-version", "fail", "frontend/vendor/ 里有 2 个");
  });

  it("仓库根没有 package.json 时看应用包的 packageManager", () => {
    const files = patchJson(authHost(), "frontend/package.json", ({ packageManager, ...pkg }) => pkg);
    expectStatus(files, "package-manager", "fail", "缺少 packageManager");
  });
});

describe("构建上下文在工作区根的 Docker 检查", () => {
  const docker = (body) => auth({ Dockerfile: body });

  it("只 COPY 了工作区根的 vendor 不算,修复里给 frontend/vendor", () => {
    const report = diagnose(docker("FROM node\nCOPY vendor ./vendor\nRUN pnpm install\n"));
    const check = pick(report, "dockerfile-vendor-first");
    expect(check?.status).toBe("fail");
    expect(check?.fix).toContain("COPY frontend/vendor ./frontend/vendor");
  });

  it("COPY 整个 frontend/ 先于安装也算带上了 vendor", () => {
    expectStatus(docker("FROM node\nCOPY frontend/ ./frontend/\nRUN pnpm install\n"), "dockerfile-vendor-first", "pass");
  });

  const ignore = (text) => auth({ ".dockerignore": text });

  it(".dockerignore 规则相对上下文根:vendor/ 只排除根目录的 vendor,不波及 frontend/vendor", () => {
    expectStatus(ignore("vendor/\n/vendor\n"), "dockerignore-vendor", "pass", "没有排除 frontend/vendor/");
    expectStatus(ignore("frontend/vendor/\n"), "dockerignore-vendor", "fail", "frontend/vendor/");
    expectStatus(ignore("/frontend/vendor\n"), "dockerignore-vendor", "fail");
    expectStatus(ignore("**/vendor\n"), "dockerignore-vendor", "fail");
    expectStatus(ignore("frontend/vendor/*.tgz\n"), "dockerignore-vendor", "fail");
  });

  it("排除上级目录也算排除了 vendor", () => {
    expectStatus(ignore("frontend/\n"), "dockerignore-vendor", "fail");
    expectStatus(ignore("frontend/**\n"), "dockerignore-vendor", "fail");
    expectStatus(ignore("*\n!Dockerfile\n"), "dockerignore-vendor", "fail");
  });

  it("! 重新纳入:最后一条匹配的规则生效,且只对它匹配的路径生效", () => {
    expectStatus(ignore("frontend/vendor\n!frontend/vendor\n"), "dockerignore-vendor", "pass");
    expectStatus(ignore("frontend\n!frontend/vendor\n"), "dockerignore-vendor", "pass");
    expectStatus(ignore("*\n!frontend\n"), "dockerignore-vendor", "pass");
    expectStatus(ignore("frontend/vendor\n!vendor\n"), "dockerignore-vendor", "fail");
    expectStatus(ignore("!frontend/vendor\nfrontend\n"), "dockerignore-vendor", "fail");
  });

  it("修复提示点名应用的 vendor 目录", () => {
    const check = pick(diagnose(ignore("frontend\n")), "dockerignore-vendor");
    expect(check?.fix).toContain("!frontend/vendor");
  });
});

describe("按 pnpm-workspace.yaml 的 packages 发现应用", () => {
  const ROOT = "/host/frontend";
  const dirs = (files, root = ROOT) => discoverApps(scopedFs(memoryFs(files, root), root)).map((app) => app.dir);
  const app = JSON.stringify({ dependencies: { "@easy-enterprise/ui": "file:../../vendor/easy-enterprise-ui-0.6.1.tgz" } });
  const workspace = (packages) => withChanges({ "pnpm-workspace.yaml": `${packages}\nminimumReleaseAgeExclude:\n  - "@easy-enterprise/ui"\n` });

  it("不在 packages 里的目录不算应用", () => {
    expect(dirs(auth({ "tools/demo/package.json": app }), AUTH_ROOT)).toEqual(["frontend"]);
  });

  it("! 排除项去掉匹配的目录,与书写顺序无关", () => {
    const legacy = { "apps/legacy/package.json": app };
    expect(dirs(withChanges(legacy, workspace('packages:\n  - "apps/*"\n  - "!apps/legacy"')))).toEqual(["apps/web"]);
    expect(dirs(withChanges(legacy, workspace('packages:\n  - "!**/legacy"\n  - "apps/*"')))).toEqual(["apps/web"]);
    expect(dirs(withChanges(legacy, workspace('packages:\n  - "apps/*"')))).toEqual(["apps/legacy", "apps/web"]);
  });

  it("序列项与键同列(PyYAML / js-yaml 的输出)也认", () => {
    expect(dirs(workspace('packages:\n- "apps/*"'))).toEqual(["apps/web"]);
    expect(dirs(auth({ "pnpm-workspace.yaml": 'packages:\n- frontend\nminimumReleaseAgeExclude:\n- "@easy-enterprise/ui"\n' }), AUTH_ROOT)).toEqual(["frontend"]);
  });

  it("** 跨层展开,跳过 node_modules;不含 ** 的目录本身", () => {
    const nested = { "apps/admin/web/package.json": app, "apps/web/node_modules/x/package.json": app, "apps/package.json": app };
    expect(dirs(withChanges(nested, workspace('packages:\n  - "apps/**"')))).toEqual(["apps/admin/web", "apps/web"]);
    expect(dirs(withChanges(nested, workspace('packages:\n  - "apps/*"')))).toEqual(["apps/web"]);
  });

  it("没写 packages 时按 apps/*", () => {
    expect(dirs(workspace(""))).toEqual(["apps/web"]);
    expect(dirs(goodHost())).toEqual(["apps/web"]);
  });
});

describe("修复提示按实际布局给路径", () => {
  it("应用依赖写错时,提示里同时给工作区根 vendor 与应用自带 vendor 两种写法", () => {
    const check = pick(diagnose(dep("workspace:*")), "vendor-dependency");
    expect(check?.fix).toContain("file:../vendor/easy-enterprise-ui-X.Y.Z.tgz");
    expect(check?.fix).toContain("file:vendor/easy-enterprise-ui-X.Y.Z.tgz");
  });

  it("样式检查的提示点名实际检查的文件", () => {
    const css = auth({ "frontend/src/styles/index.css": '@import "tailwindcss";\n@import "@easy-enterprise/ui/layers.css";\n' });
    const report = diagnose(css);
    expect(pick(report, "layers-css-first")?.fix).toContain("frontend/src/styles/index.css");
    expect(pick(report, "tailwind-source")?.fix).toContain("frontend/src/styles/index.css 里写 @source \"../../node_modules/@easy-enterprise/ui/src\"");
  });

  it("找不到应用时,提示覆盖两种布局并提到 packages", () => {
    const check = pick(diagnose(auth({ "pnpm-workspace.yaml": 'packages:\n  - "web"\nminimumReleaseAgeExclude:\n  - "@easy-enterprise/ui"\n' })), "apps-found");
    expect(check?.fix).toContain("file:vendor/");
    expect(check?.fix).toContain("packages");
  });
});
