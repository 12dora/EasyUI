/**
 * UI-RULES.md 的 doctor 接线:`--rules` 打印路径;`--suggest` 在 agent 指引没引用它时给一条 suggest-ui-rules。
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { UsageError, parseArgs, scopedFs } from "./doctor-core.mjs";
import { UI_RULES_PATH, main } from "./doctor.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const CLI = fileURLToPath(new URL("./doctor.mjs", import.meta.url));
const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];

function suggest(extra = {}, version = "0.13.0") {
  const files = withChanges({ [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }), ...extra });
  return runSuggest({ fs: scopedFs(memoryFs(files), ROOT), apps: APPS });
}

const rows = (checks) => checks.filter((check) => check.id === "suggest-ui-rules");

describe("--rules", () => {
  it("随包的 UI-RULES.md 存在,路径在包根", () => {
    expect(path.basename(UI_RULES_PATH)).toBe("UI-RULES.md");
    expect(existsSync(UI_RULES_PATH)).toBe(true);
    expect(readFileSync(UI_RULES_PATH, "utf8")).toContain("easy-ui/field-help-text");
  });

  it("main 只打印路径、退出码 0,不需要 frontend 根", () => {
    const out = [];
    const code = main(["--rules"], { cwd: "/nowhere", write: (text) => out.push(text) });
    expect([code, out]).toEqual([0, [UI_RULES_PATH]]);
  });

  it("参数解析认 --rules;CLI 端到端打印绝对路径", () => {
    expect(parseArgs(["--rules"]).rules).toBe(true);
    expect(() => parseArgs(["--rule"])).toThrow(UsageError);
    const result = spawnSync(process.execPath, [CLI, "--rules"], { cwd: "/", encoding: "utf8" });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(UI_RULES_PATH);
  });
});

describe("suggest-ui-rules", () => {
  it("没有 CLAUDE.md / AGENTS.md:给一条警告", () => {
    const [found] = rows(suggest());
    expect(found).toMatchObject({ status: "warn", file: "" });
    expect(found.detail).toContain("没有找到");
  });

  it("有指引但没引用:点名文件", () => {
    const [found] = rows(suggest({ "CLAUDE.md": "# 规则\n不要手写样式\n" }));
    expect(found).toMatchObject({ status: "warn", file: "CLAUDE.md" });
  });

  it("frontend 根或仓库根的指引引用了 UI-RULES.md:不提示", () => {
    expect(rows(suggest({ "AGENTS.md": "界面规则见 node_modules/@easy-enterprise/ui/UI-RULES.md" }))).toEqual([]);
    expect(rows(suggest({ "../CLAUDE.md": "先读 UI-RULES.md" }))).toEqual([]);
  });

  it("库版本低于 0.13.0 时不提示(还没有这份文件)", () => {
    expect(rows(suggest({}, "0.12.0"))).toEqual([]);
  });
});
