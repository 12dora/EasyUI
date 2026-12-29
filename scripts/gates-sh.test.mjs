// @vitest-environment node
/**
 * gates.sh 的执行层回归:选择逻辑的纯函数测不到「步骤失败被吞」与「git 失败被当成没有改动」。
 * 在临时 git 仓库里放一份脚本,用 PATH 上的假 pnpm 决定各步成败,断言整体退出码与汇总。
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPTS = path.dirname(new URL(import.meta.url).pathname);
let repo = "";
let aux = "";
let bin = "";
let testqBin = "";
const REPORT = "node_modules/.cache/easyui-gates/last-vitest.json";

const git = (...args) =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "user.name=alice", "-c", "user.email=alice@example.com", ...args], { cwd: repo, stdio: "ignore" });

function write(file, text) {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), text);
}

beforeAll(() => {
  repo = mkdtempSync(path.join(tmpdir(), "gates-sh-test-"));
  // 假 pnpm 与调用记录放在仓库之外,否则它们是未跟踪文件,「干净工作区」就不干净了。
  aux = mkdtempSync(path.join(tmpdir(), "gates-sh-aux-"));
  bin = path.join(aux, "bin");
  mkdirSync(bin);
  // 假 pnpm:参数含 FAKE_FAIL_ON 里的词就失败,否则成功;每次调用记到 calls.log。
  writeFileSync(
    path.join(bin, "pnpm"),
    '#!/usr/bin/env bash\necho "$*" >>"$FAKE_CALLS"\nfor word in $FAKE_FAIL_ON; do\n  case " $* " in *" $word "*) exit 1 ;; esac\ndone\nexit 0\n',
  );
  chmodSync(path.join(bin, "pnpm"), 0o755);
  // 假 testq:记录自身参数;vitest 子命令直接按 FAKE_FAIL_ON 返回,auto/run 把 {workers} 换成 3 并导出 TESTQ_WORKERS=3 后执行 `--` 之后的命令。
  testqBin = path.join(aux, "testq-bin");
  mkdirSync(testqBin);
  writeFileSync(
    path.join(testqBin, "testq"),
    [
      "#!/usr/bin/env bash",
      'echo "testq $*" >>"$FAKE_CALLS"',
      'if [[ $1 == vitest ]]; then',
      '  for word in $FAKE_FAIL_ON; do case " $* " in *" $word "*) exit 1 ;; esac; done',
      "  exit 0",
      "fi",
      'while [[ $# -gt 0 && $1 != -- ]]; do shift; done',
      "shift",
      'args=("${@//\\{workers\\}/3}")',
      'TESTQ_WORKERS=3 exec "${args[@]}"',
      "",
    ].join("\n"),
  );
  chmodSync(path.join(testqBin, "testq"), 0o755);
  mkdirSync(path.join(repo, "scripts"));
  for (const file of ["gates.sh", "gates-select.mjs"]) copyFileSync(path.join(SCRIPTS, file), path.join(repo, "scripts", file));
  // 选择器只用 selectEntries 取入口:这里没有任何入口。
  write("scripts/api-surface.mjs", "export const selectEntries = () => [];\n");
  write("package.json", JSON.stringify({ name: "fixture", exports: {} }));
  write("src/a.ts", "export const a = 1;\n");
  write("src/a.test.ts", "export {};\n");
  write(".gitignore", "node_modules/\n");
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "base");
});

afterAll(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(aux, { recursive: true, force: true });
});

// 本机若装了真 testq,PATH 里那个目录要换成「少了 testq 的镜像」(目录里还有 node 等):缺省用例要证明
// 没有 testq 时封顶 4,也不能去抢真实的调度额度。
function withoutTestqGrant(env) {
  const { TESTQ_WORKERS: _w, TESTQ_GRANT: _g, ...rest } = env;
  return rest;
}

function pathWithoutTestq() {
  return (process.env.PATH ?? "")
    .split(path.delimiter)
    .map((dir, index) => {
      if (!existsSync(path.join(dir, "testq"))) return dir;
      const mirror = path.join(aux, `mirror-${index}`);
      mkdirSync(mirror, { recursive: true });
      for (const name of readdirSync(dir)) if (name !== "testq" && !existsSync(path.join(mirror, name))) symlinkSync(path.join(dir, name), path.join(mirror, name));
      return mirror;
    })
    .join(path.delimiter);
}

function run(args, failOn = "", { withTestq = false, envExtra = {} } = {}) {
  const calls = path.join(aux, "calls.log");
  rmSync(calls, { force: true });
  const front = withTestq ? `${testqBin}:${bin}` : bin;
  const result = spawnSync("bash", ["scripts/gates.sh", ...args], {
    cwd: repo,
    encoding: "utf8",
    // 门禁本身常在 testq 授权下运行:去掉继承的 TESTQ_WORKERS,免得被测脚本走嵌套分支。
    // XDG_CACHE_HOME 指到辅助目录:端口 5177 锁($XDG_CACHE_HOME/devtest-ports/5177.lock)不与宿主上正在跑 alignment 的真实门禁共用。
    env: {
      ...withoutTestqGrant(process.env),
      PATH: `${front}:${pathWithoutTestq()}`,
      TMPDIR: aux,
      XDG_CACHE_HOME: path.join(aux, "cache"),
      FAKE_FAIL_ON: failOn,
      FAKE_CALLS: calls,
      ...envExtra,
    },
  });
  const log = existsSync(calls) ? readFileSync(calls, "utf8").split("\n").filter(Boolean) : [];
  return { code: result.status, out: `${result.stdout}${result.stderr}`, calls: log };
}

const STAMP_DIR = "node_modules/.cache/easyui-gates";
const stamps = () => (existsSync(path.join(repo, STAMP_DIR)) ? readdirSync(path.join(repo, STAMP_DIR)).filter((name) => name.startsWith("alignment-") && name.endsWith(".ok")) : []);
const clearStamps = () => stamps().forEach((name) => rmSync(path.join(repo, STAMP_DIR, name), { force: true }));

function edit(files) {
  for (const file of files) write(file, `export const v = ${Math.random()};\n`);
}

function reset() {
  git("checkout", "-q", "--", ".");
}

describe("gates.sh --changed propagates failures", () => {
  it("a failing related run fails the vitest lane when no changed test follows it", () => {
    edit(["src/a.ts"]);
    const { code, out } = run(["--changed"], "related");
    reset();
    expect(code).not.toBe(0);
    expect(out).toMatch(/\[FAIL\] vitest/);
  });

  it("changed sources and tests share one vitest invocation, and its failure fails the lane", () => {
    edit(["src/a.ts", "src/a.test.ts"]);
    const { code, out, calls } = run(["--changed"], "related");
    reset();
    expect(code).not.toBe(0);
    expect(out).toMatch(/\[FAIL\] vitest/);
    const vitestCalls = calls.filter((line) => line.includes("vitest"));
    expect(vitestCalls).toHaveLength(1);
    expect(vitestCalls[0]).toMatch(/vitest related --run --passWithNoTests src\/a\.ts src\/a\.test\.ts /);
  });

  it("a failing explicit-test run fails the lane", () => {
    edit(["src/a.test.ts"]);
    const { code, out } = run(["--changed"], "run");
    reset();
    expect(code).not.toBe(0);
    expect(out).toMatch(/\[FAIL\] vitest/);
  });

  it("everything passing exits zero with an ok vitest lane", () => {
    edit(["src/a.ts", "src/a.test.ts"]);
    const { code, out } = run(["--changed"]);
    reset();
    expect(code).toBe(0);
    expect(out).toMatch(/\[ok\] +vitest/);
  });

  it("a failing smells or typecheck step fails the run", () => {
    edit(["src/a.ts"]);
    expect(run(["--changed"], "./scripts/check-smells.mjs").code).not.toBe(0);
    expect(run(["--changed"], "typecheck").code).not.toBe(0);
    reset();
  });
});

describe("gates.sh vitest runner", () => {
  const vitestCall = (calls) => calls.find((line) => line.includes("vitest")) ?? "";

  it("without testq the workers are capped at 4 and a JSON report is written for --failed", () => {
    edit(["src/a.ts"]);
    const { code, calls } = run(["--changed"]);
    reset();
    expect(code).toBe(0);
    const call = vitestCall(calls);
    expect(call).toContain("--maxWorkers=4");
    expect(call).toContain("--reporter=default --reporter=json");
    expect(call).toContain(`--outputFile.json=${REPORT}`);
    expect(calls.some((line) => line.startsWith("testq"))).toBe(false);
  });

  it("with testq the vitest run goes through testq auto with --fetch", () => {
    edit(["src/a.ts"]);
    const { code, calls } = run(["--changed"], "", { withTestq: true });
    reset();
    expect(code).toBe(0);
    const scheduled = calls.find((line) => line.startsWith("testq")) ?? "";
    expect(scheduled).toMatch(
      new RegExp(`^testq auto --want 12 --mem-per 500 --label easyui vitest --fetch ${REPORT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} -- pnpm exec vitest related --run --passWithNoTests src/a\\.ts `),
    );
    expect(scheduled.endsWith(`--outputFile.json=${REPORT} --maxWorkers={workers}`)).toBe(true);
    expect(vitestCall(calls.filter((line) => !line.startsWith("testq")))).toContain("--maxWorkers=3");
  });

  it("a full run without testq uses the local runner; with testq it uses testq vitest, grouped checks and alignment auto", () => {
    const plain = run(["--full"]);
    const call = vitestCall(plain.calls);
    expect(call).toMatch(/^exec vitest run --reporter=default/);
    expect(call).toContain("--maxWorkers=4");

    clearStamps();
    const { code, out, calls } = run(["--full"], "", { withTestq: true });
    expect(code).toBe(0);
    const testqCalls = calls.filter((line) => line.startsWith("testq "));
    expect(testqCalls.some((line) => line === `testq vitest . --isolated --report ${REPORT}`)).toBe(true);
    expect(testqCalls.some((line) => line.startsWith("testq auto --want 8 --mem-per 1500 --label easyui checks --fetch "))).toBe(true);
    expect(testqCalls.some((line) => line === "testq auto --want 12 --mem-per 900 --label easyui alignment --fetch gallery/test-results -- bash scripts/gates.sh --alignment-run")).toBe(true);
    for (const lane of ["smells", "testlint", "api", "typecheck", "bundle", "pack", "vitest", "changelog", "alignment"]) {
      expect(out).toMatch(new RegExp(`\\[ok\\] +${lane}`));
    }
    const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: repo, encoding: "utf8" }).trim();
    expect(existsSync(path.join(repo, `node_modules/.cache/easyui-gates/alignment-${tree}.ok`))).toBe(true);
  });

  it("a failing lane inside the grouped checks job still reports per-lane failure", () => {
    const { code, out, calls } = run(["--full"], "typecheck", { withTestq: true });
    expect(code).not.toBe(0);
    expect(out).toMatch(/\[FAIL\] typecheck/);
    expect(out).toMatch(/\[ok\] +bundle/);
    // 干净环境缺 node_modules/.bin/tsc 时,grouped checks 必须先安装依赖而不是被提前 mkdir 跳过。
    expect(calls).toContain("install --frozen-lockfile --prefer-offline");
  });

  it("missing grouped lane results never pass even if the outer group exits zero", () => {
    const noopBin = path.join(aux, "noop-testq");
    mkdirSync(noopBin, { recursive: true });
    writeFileSync(path.join(noopBin, "testq"), "#!/usr/bin/env bash\nexit 0\n");
    chmodSync(path.join(noopBin, "testq"), 0o755);
    const { code, out } = run(["--full"], "", { envExtra: { PATH: `${noopBin}:${bin}:${pathWithoutTestq()}` } });
    expect(code).not.toBe(0);
    for (const lane of ["smells", "testlint", "api", "typecheck", "bundle", "pack"]) {
      expect(out).toMatch(new RegExp(`\\[FAIL\\] ${lane}`));
    }
  });
});

describe("gates.sh full lanes and the alignment lane", () => {
  it("a full run also covers bundle / pack / changelog / alignment, the lanes CI used to run", () => {
    const { code, out, calls } = run(["--full"]);
    expect(code).toBe(0);
    for (const lane of ["bundle", "pack", "alignment"]) expect(out).toMatch(new RegExp(`\\[ok\\] +${lane}`));
    expect(calls).toContain("bundle:check");
    expect(calls).toContain("pack:check");
    expect(calls).toContain("gallery:build");
    expect(calls.some((line) => line.includes("playwright test --project=alignment"))).toBe(true);
    // 夹具仓库没有 v* 标签:CHANGELOG 门禁说明跳过,而不是静默通过或失败。
    expect(out).toMatch(/\[ok\] +changelog/);
  });

  it("the alignment port lock is shared across different TMPDIRs under XDG_CACHE_HOME/devtest-ports", async () => {
    if (spawnSync("bash", ["-c", "command -v flock"]).status !== 0) return;
    const lock = path.join(aux, "cache", "devtest-ports", "5177.lock");
    mkdirSync(path.dirname(lock), { recursive: true });
    const holder = spawn("flock", [lock, "sleep", "0.4"]);
    // test-lint-allow real-wait: 等外部 flock 进程取得锁
    await new Promise((r) => setTimeout(r, 80));
    try {
      const otherTmp = mkdtempSync(path.join(aux, "job-tmp-"));
      const { out } = run(["--full"], "playwright", { envExtra: { TMPDIR: otherTmp } });
      expect(out).toContain(`等待端口 5177 锁 ${lock}`);
      expect(out).toContain("取本工作树构建锁 node_modules/.cache/easyui-gates/alignment-build.lock");
    } finally {
      holder.kill();
    }
  });

  it("a failing alignment lane fails the full run", () => {
    const { code, out } = run(["--full"], "playwright");
    expect(code).not.toBe(0);
    expect(out).toMatch(/\[FAIL\] alignment/);
  });

  it("a passing full run stamps the tree for release:pack; a failing one does not", () => {
    clearStamps();
    run(["--full"], "playwright");
    expect(stamps()).toEqual([]);
    expect(run(["--full"]).code).toBe(0);
    const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: repo, encoding: "utf8" }).trim();
    expect(existsSync(path.join(repo, `node_modules/.cache/easyui-gates/alignment-${tree}.ok`))).toBe(true);
  });

  it("GATES_SKIP_ALIGNMENT=1 skips the lane loudly and writes no stamp", () => {
    clearStamps();
    process.env.GATES_SKIP_ALIGNMENT = "1";
    try {
      const { code, out, calls } = run(["--full"]);
      expect(code).toBe(0);
      expect(out).toContain("[SKIP] alignment");
      expect(out).toContain("GATES_SKIP_ALIGNMENT=1");
      expect(calls.some((line) => line.includes("playwright"))).toBe(false);
      expect(stamps()).toEqual([]);
    } finally {
      delete process.env.GATES_SKIP_ALIGNMENT;
    }
  });

  it("--changed runs the alignment lane only when the decision says visual files changed", () => {
    edit(["src/a.ts"]);
    expect(run(["--changed"]).calls.some((line) => line.includes("playwright"))).toBe(false);
    reset();
    edit(["src/primitives/card.tsx"]);
    const { out, calls } = run(["--changed"]);
    reset();
    rmSync(path.join(repo, "src/primitives"), { recursive: true, force: true });
    expect(out).toMatch(/\[ok\] +alignment/);
    expect(calls.some((line) => line.includes("playwright test --project=alignment"))).toBe(true);
  });

  it("an edit to a spec prints its Playwright command without running it", () => {
    edit(["src/a.test.ts"]);
    write("gallery/tests/x.spec.ts", "export {};\n");
    const { code, out, calls } = run(["--changed"]);
    reset();
    rmSync(path.join(repo, "gallery"), { recursive: true, force: true });
    expect(code).toBe(0);
    expect(out).toContain("pnpm --dir gallery exec playwright test tests/x.spec.ts");
    expect(calls.some((line) => line.includes("playwright"))).toBe(false);
  });
});

describe("gates.sh --failed reruns only the failed test files", () => {
  const writeReport = (results) => {
    const real = realpathSync(repo);
    write(REPORT, JSON.stringify({ testResults: results.map(([file, status]) => ({ name: path.join(real, file), status })) }));
  };

  it("without a previous report it stops with a hint instead of running everything", () => {
    rmSync(path.join(repo, REPORT), { force: true });
    const { code, out, calls } = run(["--failed"]);
    expect(code).toBe(2);
    expect(out).toContain("没有上一次 vitest 记录");
    expect(calls).toEqual([]);
  });

  it("a report without failures exits zero and runs nothing", () => {
    writeReport([["src/a.test.ts", "passed"]]);
    const { code, out, calls } = run(["--failed"]);
    expect(code).toBe(0);
    expect(out).toContain("没有失败的测试文件");
    expect(calls).toEqual([]);
  });

  it("an unsuccessful report without per-file failures is not read as a clean run", () => {
    write(REPORT, JSON.stringify({ success: false, testResults: [] }));
    const { code, out, calls } = run(["--failed"]);
    expect(code).toBe(2);
    expect(out).toContain("没有可重跑的测试文件");
    expect(calls).toEqual([]);
  });

  it("failed files are rerun in one vitest run, and a failure of that run is propagated", () => {
    writeReport([["src/a.test.ts", "failed"], ["src/other.test.ts", "passed"]]);
    const ok = run(["--failed"]);
    expect(ok.code).toBe(0);
    expect(ok.calls.filter((line) => line.includes("vitest"))).toEqual([expect.stringMatching(/^exec vitest run --passWithNoTests src\/a\.test\.ts --reporter=/)]);
    writeReport([["src/a.test.ts", "failed"]]);
    const bad = run(["--failed"], "run");
    expect(bad.code).not.toBe(0);
    expect(bad.out).toMatch(/\[FAIL\] vitest/);
  });

  it("accepts remote absolute paths in the vitest JSON report", () => {
    write(REPORT, JSON.stringify({ testResults: [{ name: "/var/tmp/remote-job-42/src/a.test.ts", status: "failed" }] }));
    const { code, calls } = run(["--failed"]);
    expect(code).toBe(0);
    expect(calls.filter((line) => line.includes("vitest"))).toEqual([expect.stringMatching(/^exec vitest run --passWithNoTests src\/a\.test\.ts --reporter=/)]);
  });

  it("extra arguments are rejected", () => {
    expect(run(["--failed", "HEAD"]).code).toBe(2);
  });
});

describe("gates.sh git failures are never an empty success", () => {
  it("an invalid REF with tracked modifications exits non-zero and does not report no changes", () => {
    edit(["src/a.ts"]);
    const result = run(["--changed", "no-such-ref"]);
    const listed = run(["--list", "no-such-ref"]);
    reset();
    expect(result.code).not.toBe(0);
    expect(result.out).not.toContain("不跑任何门禁");
    expect(listed.code).not.toBe(0);
  });

  it("a clean tree still exits zero without running anything", () => {
    const { code, out } = run(["--changed"]);
    expect(code).toBe(0);
    expect(out).toContain("不跑任何门禁");
  });
});
