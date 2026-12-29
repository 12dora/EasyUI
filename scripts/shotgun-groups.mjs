// 霰弹门禁:跨文件分组的两条规则 shotgun-clone / shotgun-valueset。只依赖 node 内置模块。
//
// 顺序(Python 与 TS 一致):先按全部成员分组、算出克隆组与外层祖先,再剔除被豁免的成员
// (被豁免函数里嵌套的函数一并剔除,不会因外层被豁免而重新露出来);剩下的成员仍跨 ≥ 2 个文件才报。
// 属主的函数体 / 取值集合不在这里报(由 shotgun-owner 报)。
// 检测器噪声(见 shotgun-noise.mjs)在豁免之前剔除:噪声取值集合整组不报,登记的噪声函数(连同嵌套在里面的函数)
// 不当克隆成员;
// 被噪声剔除的成员不消耗豁免。noise 不传 = 没有噪声(行为与以前完全一样)。

export const SHOTGUN_CLONE = "shotgun-clone";
export const SHOTGUN_VALUESET = "shotgun-valueset";
const EXEMPT_HINT = "确属有意重复,在该行或上一行写「霰弹豁免：<理由>」";

function groupBy(files, pick) {
  const groups = new Map();
  for (const file of files) {
    for (const member of pick(file)) {
      const list = groups.get(member.key) ?? [];
      list.push({ ...member, file });
      groups.set(member.key, list);
    }
  }
  return groups;
}

function fileCount(members) {
  return new Set(members.map((member) => member.file.abs)).size;
}

// ------------------------------------------------------------ shotgun-clone

/** 外层大函数链:-> { cloneAncestors: 本身也是克隆组的祖先指纹, exemptBy: 祖先或自身的豁免 id } */
function lineage(member, cloneKeys) {
  const { fns } = member.file.features;
  const ancestors = new Set();
  let exemptBy = member.file.cover(member.line);
  let parent = fns[member.index][5];
  while (parent !== -1 && parent !== undefined) {
    if (cloneKeys.has(fns[parent][0])) ancestors.add(fns[parent][0]);
    exemptBy ??= member.file.cover(fns[parent][1]);
    parent = fns[parent][5];
  }
  return { ancestors, exemptBy };
}

function disjoint(left, right) {
  for (const value of left) if (right.has(value)) return false;
  return true;
}

/** 同一对文件里,外层函数已经整体成组时不再重复报内层(只报最外层的匹配)。 */
function clonePartner(member, members) {
  return members.find((other) => other.file.abs !== member.file.abs && disjoint(member.ancestors, other.ancestors));
}

function cloneFinding(member, partner) {
  return {
    file: member.file.rel,
    rule: SHOTGUN_CLONE,
    line: member.line,
    message:
      `${member.file.rel}:${member.line} 函数 ${member.name} 与 ${partner.file.rel}:${partner.line} 的 ${partner.name} 函数体相同` +
      `——请保留一处并改为调用它;${EXEMPT_HINT}`,
  };
}

function cloneFindingsOf(members) {
  const findings = [];
  const seen = new Set();
  for (const member of members) {
    if (seen.has(member.file.abs)) continue;
    const partner = clonePartner(member, members);
    if (!partner) continue;
    seen.add(member.file.abs);
    findings.push(cloneFinding(member, partner));
  }
  return findings;
}

/** 成员本身或任一外层大函数登记为噪声(同豁免:嵌套在里面的函数一并剔除)。 */
function isNoiseMember(member, noise) {
  const { fns } = member.file.features;
  let index = member.index;
  while (index !== -1 && index !== undefined) {
    if (noise.isCloneNoise(member.file, fns[index][2])) return true;
    index = fns[index][5];
  }
  return false;
}

/** 剔除登记为噪声的函数,并按剔除的成员数计数。 */
function withoutNoise(members, noise) {
  if (!noise?.hasClones()) return members;
  const kept = members.filter((member) => !isNoiseMember(member, noise));
  if (kept.length < members.length) noise.add("registered", members.length - kept.length);
  return kept;
}

/** ownerFps = 属主函数体指纹(这些组归 shotgun-owner);usage = 豁免使用登记;noise = 噪声上下文(可省)。 */
export function cloneFindings(files, ownerFps, usage, noise = null) {
  const groups = groupBy(files, (file) => file.features.fns.map(([key, line, name], index) => ({ key, line, name, index })));
  const cloneKeys = new Set([...groups].filter(([, members]) => fileCount(members) >= 2).map(([key]) => key));
  const findings = [];
  for (const key of cloneKeys) {
    if (ownerFps.has(key)) continue;
    const members = withoutNoise(groups.get(key), noise).map((member) => ({ ...member, ...lineage(member, cloneKeys) }));
    for (const member of members) usage.mark(member.exemptBy);
    findings.push(...cloneFindingsOf(members.filter((member) => member.exemptBy === undefined)));
  }
  return findings;
}

// ------------------------------------------------------------ shotgun-valueset

function valuesetFinding(member, other, count) {
  return {
    file: member.file.rel,
    rule: SHOTGUN_VALUESET,
    line: member.line,
    message:
      `${member.file.rel}:${member.line} 取值集合 ${member.display} 在 ${count} 个文件里各写一份` +
      `(另见 ${other.file.rel}:${other.line})——请定义在一处并引用;确属不同口径写「霰弹豁免：<理由>」`,
  };
}

/** 整组是噪声 -> 按文件数计数并返回 true(只看跨 ≥ 2 个文件的组;内置优先于登记)。 */
function isNoiseGroup(key, all, noise) {
  if (!noise) return false;
  noise.seeValues(key);
  if (fileCount(all) < 2) return false;
  const kind = noise.valuesetKind(key);
  if (kind) noise.add(kind, fileCount(all));
  return Boolean(kind);
}

/** ownerKeys = 属主取值集合(这些组归 shotgun-owner);usage = 豁免使用登记;noise = 噪声上下文(可省)。 */
export function valuesetFindings(files, ownerKeys, usage, noise = null) {
  const groups = groupBy(files, (file) =>
    file.features.colls.filter((item) => item[4] === 1).map(([key, display, line]) => ({ key, display, line })),
  );
  const findings = [];
  for (const [key, all] of groups) {
    if (ownerKeys.has(key) || isNoiseGroup(key, all, noise) || fileCount(all) < 2) continue;
    const members = all.filter((member) => {
      const exemptBy = member.file.cover(member.line);
      usage.mark(exemptBy);
      return exemptBy === undefined;
    });
    const count = fileCount(members);
    if (count < 2) continue;
    const firstPerFile = new Map();
    for (const member of members) if (!firstPerFile.has(member.file.abs)) firstPerFile.set(member.file.abs, member);
    for (const member of firstPerFile.values()) {
      const other = members.find((candidate) => candidate.file.abs !== member.file.abs);
      findings.push(valuesetFinding(member, other, count));
    }
  }
  return findings;
}
