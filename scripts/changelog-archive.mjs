#!/usr/bin/env node
// 把 CHANGELOG.md 里早于最近 N 个次版本的 `## x.y.z` 章节挪到 docs/CHANGELOG-ARCHIVE.md 顶部。
// 默认 dry-run;`--write` 才写盘。可重复跑:归档已有的版本不复制,CHANGELOG 里该走的仍删掉。
//
//   node scripts/changelog-archive.mjs
//   node scripts/changelog-archive.mjs --write
//   node scripts/changelog-archive.mjs --keep 2 --write
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DEFAULT_KEEP = 3;
export const CHANGELOG_FILE = "CHANGELOG.md";
export const ARCHIVE_FILE = "docs/CHANGELOG-ARCHIVE.md";

/** `0.46.1` → `0.46`(按次版本归档,补丁跟所在次版本走)。 */
export function minorOf(version) {
  const [major, minor] = version.split(".");
  return `${major}.${minor}`;
}

export function parseArgs(argv) {
  const options = { keep: DEFAULT_KEEP, write: false, error: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--write") {
      options.write = true;
    } else if (argv[i] === "--keep") {
      const value = argv[i + 1];
      const n = Number(value);
      if (!value || value.startsWith("--") || !Number.isInteger(n) || n < 1) options.error = "--keep 需要 ≥1 的整数";
      else options.keep = n;
      i += 1;
    } else {
      options.error = `未知参数:${argv[i]}`;
    }
  }
  return options;
}

/** 拆成文首(标题与版本章节之前的说明)与按版本的章节,章节原文(含标题)原样保留。 */
export function splitChangelog(text) {
  const matches = [...text.matchAll(/^## (\d+\.\d+\.\d+)\s*$/gm)];
  if (matches.length === 0) return { preamble: text, sections: [] };
  const preamble = text.slice(0, matches[0].index);
  const sections = matches.map((match, index) => {
    const start = match.index;
    const end = index + 1 < matches.length ? matches[index + 1].index : text.length;
    return { version: match[1], text: text.slice(start, end) };
  });
  return { preamble, sections };
}

function detectEol(text) {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

function toLf(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function withEol(lfText, eol) {
  return eol === "\r\n" ? lfText.replace(/\n/g, "\r\n") : lfText;
}

function archiveHeader(version) {
  return `# 变更记录归档(${version} 及更早)\n\n不随包发布;较新版本见仓库根目录 CHANGELOG.md。\n\n`;
}

function joinDocument(preamble, sections, eol) {
  const pre = toLf(preamble);
  if (sections.length === 0) {
    const body = pre.endsWith("\n") ? pre : `${pre}\n`;
    return withEol(body, eol);
  }
  return withEol(`${pre.trimEnd()}\n\n${sections.map((section) => toLf(section.text).trimEnd()).join("\n\n")}\n`, eol);
}

/**
 * 算出新的 CHANGELOG / 归档正文。不碰磁盘。
 *
 * @returns {{ kept: object[], moving: object[], novel: object[], nextChangelog: string, nextArchive: string, changed: boolean, keepMinors: string[] }}
 */
export function planArchive({ changelog, archive = "", keep = DEFAULT_KEEP }) {
  const parsed = splitChangelog(changelog);
  const archived = splitChangelog(archive);
  const archivedVersions = new Set(archived.sections.map((section) => section.version));
  const seenMinors = [];
  for (const section of parsed.sections) {
    const minor = minorOf(section.version);
    if (!seenMinors.includes(minor)) seenMinors.push(minor);
  }
  const keepMinors = seenMinors.slice(0, keep);
  const keepSet = new Set(keepMinors);
  const kept = parsed.sections.filter((section) => keepSet.has(minorOf(section.version)));
  const moving = parsed.sections.filter((section) => !keepSet.has(minorOf(section.version)));
  const novel = moving.filter((section) => !archivedVersions.has(section.version));
  const changelogEol = detectEol(changelog);
  const archiveEol = archive.includes("\r\n") ? "\r\n" : changelogEol;
  const nextChangelog = joinDocument(parsed.preamble, kept, changelogEol);
  const nextArchive =
    novel.length === 0
      ? archive
      : joinDocument(archiveHeader(novel[0].version), [...novel, ...archived.sections], archiveEol);
  return {
    kept,
    moving,
    novel,
    nextChangelog,
    nextArchive,
    changed: nextChangelog !== changelog || nextArchive !== archive,
    keepMinors,
  };
}

function describePlan(plan, keep) {
  if (!plan.changed) return [`无需归档:CHANGELOG.md 已是最近 ${keep} 个次版本`];
  const lines = [`将从 CHANGELOG.md 移走 ${plan.moving.length} 个版本章节(保留次版本 ${plan.keepMinors.join(" / ")}):`];
  const novelSet = new Set(plan.novel.map((section) => section.version));
  for (const section of plan.moving) {
    lines.push(`  ${section.version}${novelSet.has(section.version) ? "" : " (归档已有,只从 CHANGELOG 删除)"}`);
  }
  return lines;
}

/** 纯函数入口:返回要打印的行与写盘内容。 */
export function runArchive({ changelog, archive = "", keep = DEFAULT_KEEP, write = false }) {
  const plan = planArchive({ changelog, archive, keep });
  const log = describePlan(plan, keep);
  if (!write && plan.changed) log.push("dry-run,加 --write 才写盘");
  return { plan, log, changelog: write ? plan.nextChangelog : changelog, archive: write ? plan.nextArchive : archive };
}

function main(argv) {
  const options = parseArgs(argv);
  if (options.error) {
    console.error(options.error);
    return 2;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const changelogPath = path.join(root, CHANGELOG_FILE);
  const archivePath = path.join(root, ARCHIVE_FILE);
  const changelog = readFileSync(changelogPath, "utf8");
  const archive = existsSync(archivePath) ? readFileSync(archivePath, "utf8") : "";
  const result = runArchive({ changelog, archive, keep: options.keep, write: options.write });
  for (const line of result.log) console.log(line);
  if (!options.write || !result.plan.changed) return 0;
  writeFileSync(changelogPath, result.plan.nextChangelog);
  mkdirSync(path.dirname(archivePath), { recursive: true });
  writeFileSync(archivePath, result.plan.nextArchive);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
