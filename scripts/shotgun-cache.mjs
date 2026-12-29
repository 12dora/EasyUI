// 霰弹门禁:逐文件特征缓存。
//
// 缓存文件由调用方给路径(CLI 用 `$XDG_CACHE_HOME/quality-gates-shotgun/<sha1(仓库根)>-ts.json`)。
// 每个文件按 路径 + 大小 + mtime_ns + 函数体下限 命中;整份缓存带工具戳(提取器源码哈希 + 运行时主版本),
// 戳不符 / 缓存坏了就静默重建。写回时与磁盘上的旧条目合并,只丢掉已删除的文件。
// 只依赖 node 内置模块。
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { extractFeatures } from "./shotgun-features.mjs";

const EXTRACTOR_SOURCES = ["./shotgun-extract.mjs", "./shotgun-features.mjs", "./shotgun-comments.mjs"];

function sourceTexts() {
  const self = fileURLToPath(import.meta.url);
  const sources = EXTRACTOR_SOURCES.map((source) => fileURLToPath(new URL(source, import.meta.url)));
  // 打成单文件后提取器源码不在旁边:用本文件(即打包产物)自身的哈希。
  const files = sources.every((file) => existsSync(file)) ? sources : [self];
  return files.map((file) => readFileSync(file));
}

/** 工具戳:提取器源码 + typescript 与 node 的主版本。提取口径一变,旧缓存自动作废。 */
export function toolVersion(ts) {
  const hash = createHash("sha1");
  for (const text of sourceTexts()) hash.update(text);
  hash.update(`ts${String(ts.version).split(".")[0]}|node${process.versions.node.split(".")[0]}`);
  return hash.digest("hex").slice(0, 16);
}

/** 缓存文件的默认位置($XDG_CACHE_HOME,没有就是 主目录/.cache;HOME 没设时用 os.homedir())。 */
export function defaultCachePath(repoRoot, env = process.env, home = env.HOME || os.homedir()) {
  const base = env.XDG_CACHE_HOME || path.join(home, ".cache");
  const digest = createHash("sha1").update(repoRoot).digest("hex");
  return path.join(base, "quality-gates-shotgun", `${digest}-ts.json`);
}

function loadEntries(cachePath, version) {
  if (!cachePath) return {};
  try {
    const json = JSON.parse(readFileSync(cachePath, "utf8"));
    return json && json.v === version && json.files && typeof json.files === "object" ? json.files : {};
  } catch {
    return {};
  }
}

/**
 * 打开缓存。-> { get(abs) -> features | null, save(), stats: {hits, misses} }
 * key 是文件绝对路径。
 */
export function openFeatureStore({ ts, cachePath, minNodes }) {
  const version = toolVersion(ts);
  const entries = loadEntries(cachePath, version);
  const memo = new Map();
  const stats = { hits: 0, misses: 0, dirty: false };

  function compute(abs) {
    let stat;
    try {
      stat = statSync(abs, { bigint: true });
    } catch {
      return null;
    }
    // key 用绝对路径:同一份缓存文件可能被不同 cwd 的运行共用,相对路径会撞车。
    const key = abs;
    const size = String(stat.size);
    const mtime = String(stat.mtimeNs);
    const cached = entries[key];
    if (cached && cached[0] === size && cached[1] === mtime && cached[2] === minNodes) {
      stats.hits += 1;
      return cached[3];
    }
    const features = extractFeatures({ ts, text: readFileSync(abs, "utf8"), fileName: abs, minNodes });
    entries[key] = [size, mtime, minNodes, features];
    stats.misses += 1;
    stats.dirty = true;
    return features;
  }

  function get(abs) {
    if (!memo.has(abs)) memo.set(abs, compute(abs));
    return memo.get(abs);
  }

  /** 已删除文件的条目顺手清掉,免得缓存只增不减。 */
  function prune() {
    for (const key of Object.keys(entries)) {
      if (!existsSync(key)) delete entries[key];
    }
  }

  function save() {
    if (!cachePath || !stats.dirty) return;
    // 别的运行(另一个 targets / cwd)可能刚写过:先并入磁盘上的条目,本次算的优先。
    const merged = { ...loadEntries(cachePath, version), ...entries };
    for (const key of Object.keys(merged)) entries[key] = merged[key];
    prune();
    try {
      mkdirSync(path.dirname(cachePath), { recursive: true });
      const temporary = `${cachePath}.${process.pid}.tmp`;
      writeFileSync(temporary, JSON.stringify({ v: version, files: entries }));
      renameSync(temporary, cachePath);
    } catch {
      // 写不了缓存只是下次慢一点,不影响判定。
    }
  }

  return { get, save, stats };
}
