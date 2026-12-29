/**
 * CHANGELOG 归档脚本的判定逻辑单测。
 *
 * 只喂字符串:不碰仓库里的 CHANGELOG.md。要保证「最近 N 个次版本留下、更早的原样挪到归档顶部」,
 * 并且再跑一遍不会复制。
 */
import { describe, expect, it } from "vitest";

import { DEFAULT_KEEP, minorOf, parseArgs, planArchive, runArchive, splitChangelog } from "./changelog-archive.mjs";

const PREAMBLE = "# 更新记录\n\n说明。\n\n## 兼容性\n\n| 项 | 说明 |\n| --- | --- |\n| X | 1 |\n\n";

function section(version, body = "### 变更\n\n- 一项。\n\n") {
  return `## ${version}\n\n${body}`;
}

function changelogOf(versions) {
  return (
    PREAMBLE +
    versions
      .map((version, index) => {
        const text = section(version);
        return index === versions.length - 1 ? `${text.trimEnd()}\n` : text;
      })
      .join("")
  );
}

describe("minorOf / parseArgs", () => {
  it("次版本忽略补丁号", () => {
    expect(minorOf("0.46.1")).toBe("0.46");
    expect(minorOf("1.0.0")).toBe("1.0");
  });

  it("默认 dry-run、keep=3;--write 与 --keep 可组合", () => {
    expect(parseArgs([])).toEqual({ keep: DEFAULT_KEEP, write: false, error: null });
    expect(parseArgs(["--write"])).toEqual({ keep: 3, write: true, error: null });
    expect(parseArgs(["--keep", "2", "--write"])).toEqual({ keep: 2, write: true, error: null });
  });

  it("--keep 缺值 / 非正整数、未知参数都报错", () => {
    expect(parseArgs(["--keep"]).error).toContain("--keep");
    expect(parseArgs(["--keep", "0"]).error).toContain("--keep");
    expect(parseArgs(["--nope"]).error).toContain("未知参数");
  });
});

describe("splitChangelog", () => {
  it("文首与版本章节分开,章节原文保留", () => {
    const text = changelogOf(["0.46.1", "0.46.0"]);
    const { preamble, sections } = splitChangelog(text);

    expect(preamble).toBe(PREAMBLE);
    expect(sections.map((s) => s.version)).toEqual(["0.46.1", "0.46.0"]);
    expect(sections[0].text).toBe(section("0.46.1"));
  });

  it("没有版本标题时整份当文首", () => {
    expect(splitChangelog("# 更新记录\n")).toEqual({ preamble: "# 更新记录\n", sections: [] });
  });
});

describe("planArchive", () => {
  const full = changelogOf(["0.47.0", "0.46.1", "0.46.0", "0.45.0", "0.44.0", "0.43.0"]);

  it("默认保留最近 3 个次版本,更早的按原顺序预备挪到归档顶部", () => {
    const plan = planArchive({ changelog: full, keep: 3 });

    expect(plan.keepMinors).toEqual(["0.47", "0.46", "0.45"]);
    expect(plan.kept.map((s) => s.version)).toEqual(["0.47.0", "0.46.1", "0.46.0", "0.45.0"]);
    expect(plan.moving.map((s) => s.version)).toEqual(["0.44.0", "0.43.0"]);
    expect(plan.nextChangelog).toBe(changelogOf(["0.47.0", "0.46.1", "0.46.0", "0.45.0"]));
    expect(plan.nextChangelog.endsWith("\n")).toBe(true);
    expect(plan.nextChangelog.endsWith("\n\n")).toBe(false);
    expect(plan.nextArchive.startsWith("# 变更记录归档(0.44.0 及更早)\n")).toBe(true);
    expect(plan.nextArchive).toContain("\n\n## 0.44.0");
    expect(plan.nextArchive).toContain("\n\n## 0.43.0");
    expect(plan.nextArchive.endsWith("\n")).toBe(true);
    expect(plan.nextArchive.endsWith("\n\n")).toBe(false);
    expect(plan.nextArchive.indexOf("## 0.44.0")).toBeLessThan(plan.nextArchive.indexOf("## 0.43.0"));
    expect(plan.changed).toBe(true);
  });

  it("归档已有内容时新章节插到顶部,不改旧章节原文", () => {
    const old = "# 变更记录归档(0.42.0 及更早)\n\n不随包发布;较新版本见仓库根目录 CHANGELOG.md。\n\n" + section("0.42.0");
    const plan = planArchive({ changelog: changelogOf(["0.45.0", "0.44.0", "0.43.0", "0.42.0"]), archive: old, keep: 2 });

    expect(plan.nextArchive.startsWith("# 变更记录归档(0.43.0 及更早)\n")).toBe(true);
    expect(plan.nextArchive).toContain("\n\n## 0.42.0");
    expect(plan.nextArchive).toContain(section("0.43.0"));
    expect(plan.nextArchive.endsWith(`${section("0.42.0").trimEnd()}\n`)).toBe(true);
    expect(plan.nextArchive.endsWith("\n\n")).toBe(false);
    expect(plan.novel.map((s) => s.version)).toEqual(["0.43.0"]);
  });

  it("CRLF 输入保持 CRLF,章节之间恰好一空行,文末单换行", () => {
    const changelog = changelogOf(["0.47.0", "0.46.0", "0.45.0", "0.44.0"]).replace(/\n/g, "\r\n");
    const plan = planArchive({ changelog, keep: 3 });
    const lfChangelog = plan.nextChangelog.replace(/\r\n/g, "\n");
    const lfArchive = plan.nextArchive.replace(/\r\n/g, "\n");

    expect(plan.nextChangelog).toContain("\r\n");
    expect(plan.nextChangelog.includes("\n") && !plan.nextChangelog.replace(/\r\n/g, "").includes("\n")).toBe(true);
    expect(lfChangelog).toBe(changelogOf(["0.47.0", "0.46.0", "0.45.0"]));
    expect(plan.nextChangelog.endsWith("\r\n")).toBe(true);
    expect(plan.nextChangelog.endsWith("\r\n\r\n")).toBe(false);
    expect(lfArchive).toContain("\n\n## 0.44.0");
    expect(plan.nextArchive.endsWith("\r\n")).toBe(true);
    expect(plan.nextArchive.endsWith("\r\n\r\n")).toBe(false);
  });

  it("归档已有该版本则不复制,仍从 CHANGELOG 删掉", () => {
    const archive = "# 变更记录归档(0.44.0 及更早)\n\n不随包发布;较新版本见仓库根目录 CHANGELOG.md。\n\n" + section("0.44.0");
    const plan = planArchive({ changelog: changelogOf(["0.46.0", "0.45.0", "0.44.0"]), archive, keep: 2 });

    expect(plan.novel).toEqual([]);
    expect(plan.nextArchive).toBe(archive);
    expect(plan.nextChangelog).toBe(changelogOf(["0.46.0", "0.45.0"]));
    expect(plan.changed).toBe(true);
  });

  it("已经只剩最近 N 个次版本时 idempotent", () => {
    const changelog = changelogOf(["0.46.1", "0.46.0", "0.45.0"]);
    const plan = planArchive({ changelog, keep: 3 });

    expect(plan.moving).toEqual([]);
    expect(plan.nextChangelog).toBe(changelog);
    expect(plan.changed).toBe(false);
  });
});

describe("runArchive", () => {
  it("dry-run 不改正文并提示 --write", () => {
    const changelog = changelogOf(["0.47.0", "0.46.0", "0.45.0", "0.44.0"]);
    const result = runArchive({ changelog, keep: 3, write: false });

    expect(result.changelog).toBe(changelog);
    expect(result.log.some((line) => line.includes("dry-run"))).toBe(true);
    expect(result.plan.changed).toBe(true);
  });

  it("--write 返回裁切后的正文;再跑一遍不变", () => {
    const changelog = changelogOf(["0.47.0", "0.46.0", "0.45.0", "0.44.0"]);
    const written = runArchive({ changelog, keep: 3, write: true });
    const again = runArchive({ changelog: written.changelog, archive: written.archive, keep: 3, write: true });

    expect(written.changelog).toBe(changelogOf(["0.47.0", "0.46.0", "0.45.0"]));
    expect(again.plan.changed).toBe(false);
    expect(again.log[0]).toContain("无需归档");
  });
});
