/**
 * FlowTreeCanvas 纯计算模型:
 * - 列宽、分叉中心与分叉/汇合横轨像素坐标(不量 DOM);
 * - 终结判定、卡片计数、分支内嵌问题汇总与分支移位规则;
 * - 高亮路径(节点、纵线、横轨高亮段);
 * - 键盘游走顺序与删改后的焦点回退目标。
 */
import type { FlowTreeBranch, FlowTreeIssue, FlowTreeStep } from "./flow-tree-types";

export const DEFAULT_STEP_WIDTH = 220;
export const BRANCH_GAP = 32;

export type FlowTreeForkStep = FlowTreeStep & { readonly branches: readonly FlowTreeBranch[] };

/** 是否为分叉步骤(`branches` 存在即分叉,空数组也是分叉)。 */
export function isForkStep(step: FlowTreeStep): step is FlowTreeForkStep {
  return step.branches !== undefined;
}

/** 分支是否以终结步骤结束(空分支默认汇合)。 */
export function isBranchTerminal(branch: FlowTreeBranch): boolean {
  const last = branch.steps[branch.steps.length - 1];
  return last ? isStepTerminal(last) : false;
}

/** 步骤是否终结:显式 `terminal`,或所有分支均终结的非空分叉。 */
export function isStepTerminal(step: FlowTreeStep): boolean {
  if (step.terminal) return true;
  if (!isForkStep(step) || step.branches.length === 0) return false;
  return step.branches.every(isBranchTerminal);
}

/** 统计序列内所有层级的卡片数(不含分叉标签本身)。 */
export function countSequenceCards(steps: readonly FlowTreeStep[]): number {
  let total = 0;
  for (const step of steps) {
    total += isForkStep(step) ? countForkCards(step) : 1;
  }
  return total;
}

function countForkCards(fork: FlowTreeForkStep): number {
  let total = 0;
  for (const branch of fork.branches) total += countBranchCards(branch);
  return total;
}

/** 统计分支内所有层级的卡片数(折叠按钮「展开 N 个步骤」用)。 */
export function countBranchCards(branch: FlowTreeBranch): number {
  return countSequenceCards(branch.steps);
}

/** 汇总分支后代中最高严重级别的问题(`error` 优先于 `warning`)。 */
export function branchNestedIssueTone(
  branch: FlowTreeBranch,
  issues: Readonly<Record<string, FlowTreeIssue>> | undefined,
): "error" | "warning" | null {
  if (!issues) return null;
  return sequenceIssueTone(branch.steps, issues);
}

function mergeIssueTone(a: "error" | "warning" | null, b: "error" | "warning" | null): "error" | "warning" | null {
  if (a === "error" || b === "error") return "error";
  return a ?? b;
}

function sequenceIssueTone(
  steps: readonly FlowTreeStep[],
  issues: Readonly<Record<string, FlowTreeIssue>>,
): "error" | "warning" | null {
  let tone: "error" | "warning" | null = null;
  for (const step of steps) {
    tone = mergeIssueTone(tone, issues[step.id]?.tone ?? null);
    if (tone === "error") return "error";
    if (!isForkStep(step)) continue;
    for (const branch of step.branches) {
      tone = mergeIssueTone(tone, issues[branch.id]?.tone ?? null);
      tone = mergeIssueTone(tone, sequenceIssueTone(branch.steps, issues));
      if (tone === "error") return "error";
    }
  }
  return tone;
}

export interface FlowTreeBranchPosition {
  readonly position: number;
  readonly total: number;
}

/**
 * 计算分支的 1-based 位次与总数:
 * `ordered` 分叉只计非固定分支(固定分支返回 `null`),供表头顺位号与移位读屏播报共用;
 * 非 `ordered` 分叉按物理顺序计数。
 */
export function branchOrderPosition(
  branches: readonly FlowTreeBranch[],
  index: number,
  ordered: boolean,
): FlowTreeBranchPosition | null {
  const current = branches[index];
  if (!current) return null;
  if (!ordered) return { position: index + 1, total: branches.length };
  if (current.pinned) return null;
  let position = 0;
  let total = 0;
  for (let i = 0; i < branches.length; i++) {
    if (branches[i]!.pinned) continue;
    total += 1;
    if (i <= index) position = total;
  }
  return { position, total };
}

/** 判定分支能否沿 `delta` 移动:自身固定、贴边或邻居固定均不可移动。 */
export function canMoveBranch(branches: readonly FlowTreeBranch[], index: number, delta: -1 | 1): boolean {
  const current = branches[index];
  if (!current || current.pinned) return false;
  const neighbor = branches[index + delta];
  return Boolean(neighbor && !neighbor.pinned);
}

/** 步骤(含分叉)是否处于高亮路径上:分叉随其任一高亮分支(或自身 id)高亮。 */
export function isStepHighlighted(
  step: FlowTreeStep,
  highlightedIds: ReadonlySet<string> | null | undefined,
): boolean {
  if (!highlightedIds) return false;
  if (highlightedIds.has(step.id)) return true;
  if (!isForkStep(step)) return false;
  return step.branches.some((branch) => highlightedIds.has(branch.id));
}

/** 分支出口(通往汇合轨的纵线)是否高亮:未终结且末步出口高亮(空分支看分支自身)。 */
export function isBranchExitHighlighted(
  branch: FlowTreeBranch,
  highlightedIds: ReadonlySet<string> | null | undefined,
): boolean {
  if (!highlightedIds || isBranchTerminal(branch)) return false;
  const last = branch.steps[branch.steps.length - 1];
  return last ? isStepExitHighlighted(last, highlightedIds) : highlightedIds.has(branch.id);
}

/** 终结分支(含嵌套终结分叉)是否沿高亮路径抵达终点。 */
function isBranchTerminalHighlighted(branch: FlowTreeBranch, hl: ReadonlySet<string> | null | undefined): boolean {
  if (!hl || !isBranchTerminal(branch)) return false;
  const last = branch.steps[branch.steps.length - 1];
  if (!last) return false;
  if (!isForkStep(last)) return hl.has(last.id);
  return last.branches.length === 0 ? isStepHighlighted(last, hl) : last.branches.some((b) => isBranchTerminalHighlighted(b, hl));
}

/** 步骤出口是否高亮:终结无出口;分叉看任一汇合分支出口高亮;卡片看自身高亮。 */
export function isStepExitHighlighted(
  step: FlowTreeStep,
  highlightedIds: ReadonlySet<string> | null | undefined,
): boolean {
  if (!highlightedIds || isStepTerminal(step)) return false;
  if (!isForkStep(step)) return highlightedIds.has(step.id);
  if (step.branches.length === 0) return isStepHighlighted(step, highlightedIds);
  return step.branches.some((branch) => isBranchExitHighlighted(branch, highlightedIds));
}

/**
 * 序列中 `prevStep` 到 `nextStep` 之间纵线的高亮判定:
 * - 分叉之后:任一出口高亮,且若有后续节点,后续节点也高亮;
 * - 其余情况:指向的后续节点高亮即高亮。
 */
export function isConnectorHighlighted(
  prevStep: FlowTreeStep | null,
  nextStep: FlowTreeStep | null,
  highlightedIds: ReadonlySet<string> | null | undefined,
): boolean {
  if (!highlightedIds) return false;
  if (prevStep && isForkStep(prevStep)) {
    if (!isStepExitHighlighted(prevStep, highlightedIds)) return false;
    return nextStep ? isStepHighlighted(nextStep, highlightedIds) : true;
  }
  return nextStep ? isStepHighlighted(nextStep, highlightedIds) : false;
}

/** 横轨几何与高亮段(相对于所在分叉左缘的像素坐标)。 */
export interface FlowTreeRail {
  readonly left: number;
  readonly right: number;
  readonly width: number;
  readonly highlight: { readonly left: number; readonly width: number } | null;
}

export interface FlowTreeBranchLayout {
  readonly branch: FlowTreeBranch;
  readonly collapsed: boolean;
  readonly width: number;
  readonly left: number;
  readonly centerX: number;
  readonly joins: boolean;
  readonly cardCount: number;
  readonly entryHighlighted: boolean;
  readonly exitHighlighted: boolean;
  readonly endMark: boolean;
  readonly endMarkHighlighted: boolean;
  readonly sequence: FlowTreeSequenceLayout;
}

export interface FlowTreeForkLayout {
  readonly step: FlowTreeForkStep;
  readonly width: number;
  readonly centerX: number;
  readonly joins: boolean;
  readonly highlighted: boolean;
  readonly exitHighlighted: boolean;
  readonly splitStemHighlighted: boolean;
  readonly splitRail: FlowTreeRail | null;
  readonly joinRail: FlowTreeRail | null;
  readonly branches: readonly FlowTreeBranchLayout[];
}

export interface FlowTreeStepLayout {
  readonly step: FlowTreeStep;
  readonly width: number;
  readonly terminal: boolean;
  readonly highlighted: boolean;
  readonly endMark: boolean;
  readonly fork: FlowTreeForkLayout | null;
}

export interface FlowTreeSequenceLayout {
  readonly width: number;
  readonly steps: readonly FlowTreeStepLayout[];
  readonly endMark: boolean;
  readonly endMarkHighlighted: boolean;
}

export interface FlowTreeLayoutOptions {
  stepWidth?: number;
  branchGap?: number;
  collapsedBranchIds?: ReadonlySet<string>;
  highlightedIds?: ReadonlySet<string> | null;
}

interface ResolvedLayoutOptions {
  readonly stepWidth: number;
  readonly branchGap: number;
  readonly collapsed: ReadonlySet<string>;
  readonly highlighted: ReadonlySet<string> | null;
}

const EMPTY_SET: ReadonlySet<string> = new Set();

function resolveOptions(options?: FlowTreeLayoutOptions): ResolvedLayoutOptions {
  return {
    stepWidth: options?.stepWidth ?? DEFAULT_STEP_WIDTH,
    branchGap: options?.branchGap ?? BRANCH_GAP,
    collapsed: options?.collapsedBranchIds ?? EMPTY_SET,
    highlighted: options?.highlightedIds ?? null,
  };
}

function buildRail(left: number, right: number, forkCenter: number, highlightedCenters: readonly number[]): FlowTreeRail | null {
  if (right <= left) return null;
  let highlight: { readonly left: number; readonly width: number } | null = null;
  if (highlightedCenters.length > 0) {
    const hlLeft = Math.min(forkCenter, ...highlightedCenters);
    const hlRight = Math.max(forkCenter, ...highlightedCenters);
    if (hlRight > hlLeft) highlight = { left: hlLeft, width: hlRight - hlLeft };
  }
  return { left, right, width: right - left, highlight };
}

function computeBranchLayouts(fork: FlowTreeForkStep, opts: ResolvedLayoutOptions): {
  readonly branches: readonly FlowTreeBranchLayout[];
  readonly totalWidth: number;
} {
  const branches: FlowTreeBranchLayout[] = [];
  let cursor = 0;
  for (let i = 0; i < fork.branches.length; i++) {
    const branch = fork.branches[i]!;
    const collapsed = opts.collapsed.has(branch.id);
    const sequence = collapsed
      ? { width: opts.stepWidth, steps: [], endMark: false, endMarkHighlighted: false }
      : computeSequence(branch.steps, opts, false);
    const width = Math.max(opts.stepWidth, sequence.width);
    const left = cursor;
    const joins = !isBranchTerminal(branch);
    const endMark = collapsed && !joins;
    branches.push({
      branch,
      collapsed,
      width,
      left,
      centerX: left + width / 2,
      joins,
      cardCount: countBranchCards(branch),
      entryHighlighted: Boolean(opts.highlighted?.has(branch.id)),
      exitHighlighted: isBranchExitHighlighted(branch, opts.highlighted),
      endMark,
      endMarkHighlighted: endMark && isBranchTerminalHighlighted(branch, opts.highlighted),
      sequence,
    });
    cursor += width + (i < fork.branches.length - 1 ? opts.branchGap : 0);
  }
  return { branches, totalWidth: cursor };
}

function computeJoinRail(
  branches: readonly FlowTreeBranchLayout[],
  forkCenter: number,
  joins: boolean,
): FlowTreeRail | null {
  if (!joins) return null;
  const joining = branches.filter((item) => item.joins);
  if (joining.length === 0) return null;
  const left = Math.min(forkCenter, joining[0]!.centerX);
  const right = Math.max(forkCenter, joining[joining.length - 1]!.centerX);
  const hlCenters = joining.filter((item) => item.exitHighlighted).map((item) => item.centerX);
  return buildRail(left, right, forkCenter, hlCenters);
}

function computeFork(fork: FlowTreeForkStep, opts: ResolvedLayoutOptions): FlowTreeForkLayout {
  const { branches, totalWidth } = computeBranchLayouts(fork, opts);
  const width = Math.max(opts.stepWidth, totalWidth);
  const centerX = width / 2;
  const first = branches[0];
  const last = branches[branches.length - 1];
  const hlEntries = branches.filter((item) => item.entryHighlighted).map((item) => item.centerX);
  const splitRail = first && last ? buildRail(first.centerX, last.centerX, centerX, hlEntries) : null;
  const joiningCount = branches.filter((item) => item.joins).length;
  const joins = !fork.terminal && (branches.length === 0 || joiningCount > 0);
  const joinRail = computeJoinRail(branches, centerX, joins);
  return {
    step: fork,
    width,
    centerX,
    joins,
    highlighted: isStepHighlighted(fork, opts.highlighted),
    exitHighlighted: isStepExitHighlighted(fork, opts.highlighted),
    splitStemHighlighted: hlEntries.length > 0,
    splitRail,
    joinRail,
    branches,
  };
}

function computeStepLayout(step: FlowTreeStep, opts: ResolvedLayoutOptions): FlowTreeStepLayout {
  const fork = isForkStep(step) ? computeFork(step, opts) : null;
  return {
    step,
    width: fork ? fork.width : opts.stepWidth,
    terminal: isStepTerminal(step),
    highlighted: fork ? fork.highlighted : isStepHighlighted(step, opts.highlighted),
    endMark: !fork && Boolean(step.terminal),
    fork,
  };
}

function computeSequence(steps: readonly FlowTreeStep[], opts: ResolvedLayoutOptions, isRoot: boolean): FlowTreeSequenceLayout {
  let width = opts.stepWidth;
  const layouts: FlowTreeStepLayout[] = [];
  for (const step of steps) {
    const item = computeStepLayout(step, opts);
    if (item.width > width) width = item.width;
    layouts.push(item);
  }
  const last = layouts[layouts.length - 1];
  const endMark = isRoot && Boolean(last && !last.terminal);
  const endMarkHighlighted = endMark && last ? isStepExitHighlighted(last.step, opts.highlighted) : false;
  return { width, steps: layouts, endMark, endMarkHighlighted };
}

/** 计算整棵流程树的纯像素布局与高亮分段。 */
export function computeFlowTreeLayout(
  steps: readonly FlowTreeStep[],
  options?: FlowTreeLayoutOptions,
): FlowTreeSequenceLayout {
  return computeSequence(steps, resolveOptions(options), true);
}

export type FlowTreeItemKind = "card" | "fork" | "branch";

export interface FlowTreeNavNode {
  readonly id: string;
  readonly kind: FlowTreeItemKind;
  readonly pinned: boolean;
  readonly nextId: string | null;
  readonly prevId: string | null;
  readonly leftBranchId: string | null;
  readonly rightBranchId: string | null;
  readonly forkBranches: readonly FlowTreeBranch[] | null;
  readonly forkOrdered: boolean;
  readonly branchIndex: number;
}

export interface FlowTreeNavIndex {
  /** 可见项先序列表(Home / End 与删改后焦点回退的顺序)。 */
  readonly order: readonly string[];
  readonly nodes: ReadonlyMap<string, FlowTreeNavNode>;
}

interface BranchNeighbors {
  readonly left: string | null;
  readonly right: string | null;
}

const NO_NEIGHBORS: BranchNeighbors = { left: null, right: null };

interface NavBuilder {
  readonly collapsed: ReadonlySet<string>;
  readonly order: string[];
  readonly nodes: Map<string, FlowTreeNavNode>;
}

function pushNode(builder: NavBuilder, node: FlowTreeNavNode): void {
  builder.order.push(node.id);
  builder.nodes.set(node.id, node);
}

function pushBranchNavNode(
  builder: NavBuilder,
  fork: FlowTreeForkStep,
  index: number,
  nextSiblingId: string | null,
): void {
  const branch = fork.branches[index]!;
  const left = fork.branches[index - 1]?.id ?? null;
  const right = fork.branches[index + 1]?.id ?? null;
  const collapsed = builder.collapsed.has(branch.id);
  const firstStep = collapsed ? null : (branch.steps[0] ?? null);
  pushNode(builder, {
    id: branch.id,
    kind: "branch",
    pinned: Boolean(branch.pinned),
    nextId: firstStep ? firstStep.id : nextSiblingId,
    prevId: fork.id,
    leftBranchId: left,
    rightBranchId: right,
    forkBranches: fork.branches,
    forkOrdered: Boolean(fork.ordered),
    branchIndex: index,
  });
  if (!collapsed) walkNavSequence(builder, branch.steps, nextSiblingId, branch.id, { left, right });
}

function walkNavFork(
  builder: NavBuilder,
  fork: FlowTreeForkStep,
  nextSiblingId: string | null,
  prevId: string | null,
  enclosing: BranchNeighbors,
): void {
  const firstBranch = fork.branches[0];
  pushNode(builder, {
    id: fork.id,
    kind: "fork",
    pinned: Boolean(fork.pinned),
    nextId: firstBranch ? firstBranch.id : nextSiblingId,
    prevId,
    leftBranchId: enclosing.left,
    rightBranchId: enclosing.right,
    forkBranches: null,
    forkOrdered: false,
    branchIndex: -1,
  });
  for (let i = 0; i < fork.branches.length; i++) {
    pushBranchNavNode(builder, fork, i, nextSiblingId);
  }
}

function walkNavSequence(
  builder: NavBuilder,
  steps: readonly FlowTreeStep[],
  afterSequenceId: string | null,
  parentItemId: string | null,
  enclosing: BranchNeighbors,
): void {
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    const prevId = i === 0 ? parentItemId : steps[i - 1]!.id;
    const nextSiblingId = steps[i + 1]?.id ?? afterSequenceId;
    if (isForkStep(step)) {
      walkNavFork(builder, step, nextSiblingId, prevId, enclosing);
      continue;
    }
    pushNode(builder, {
      id: step.id,
      kind: "card",
      pinned: Boolean(step.pinned),
      nextId: nextSiblingId,
      prevId,
      leftBranchId: enclosing.left,
      rightBranchId: enclosing.right,
      forkBranches: null,
      forkOrdered: false,
      branchIndex: -1,
    });
  }
}

/** 构建键盘导航索引与可见项先序列表(纯函数)。 */
export function buildFlowTreeNav(
  steps: readonly FlowTreeStep[],
  collapsedBranchIds: ReadonlySet<string> = EMPTY_SET,
): FlowTreeNavIndex {
  const builder: NavBuilder = { collapsed: collapsedBranchIds, order: [], nodes: new Map() };
  walkNavSequence(builder, steps, null, null, NO_NEIGHBORS);
  return { order: builder.order, nodes: builder.nodes };
}

function findAncestorBranches(steps: readonly FlowTreeStep[], targetId: string): string[] | null {
  for (const step of steps) {
    if (step.id === targetId) return [];
    if (!isForkStep(step)) continue;
    for (const branch of step.branches) {
      if (branch.id === targetId) return [];
      const inner = findAncestorBranches(branch.steps, targetId);
      if (inner !== null) return [branch.id, ...inner];
    }
  }
  return null;
}

/** 找到包裹 `targetId` 的所有外层分支 id(用于外部选中折叠分支内部项时自动展开)。 */
export function ancestorBranchIds(steps: readonly FlowTreeStep[], targetId: string): readonly string[] {
  return findAncestorBranches(steps, targetId) ?? [];
}

/** 判断树中是否存在给定 id(步骤、分叉或分支)。 */
export function hasFlowTreeItem(steps: readonly FlowTreeStep[], targetId: string): boolean {
  return findAncestorBranches(steps, targetId) !== null;
}

/** 节点集合变化后,为消失的 `targetId` 找回前序中最近的存活项,否则回退到首项。 */
export function fallbackItemId(
  prevOrder: readonly string[],
  nextOrder: readonly string[],
  targetId: string,
): string | null {
  const nextSet = new Set(nextOrder);
  if (nextSet.has(targetId)) return targetId;
  const idx = prevOrder.indexOf(targetId);
  for (let i = idx - 1; i >= 0; i--) {
    const candidate = prevOrder[i]!;
    if (nextSet.has(candidate)) return candidate;
  }
  return nextOrder[0] ?? null;
}
