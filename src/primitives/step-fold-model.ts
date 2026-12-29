/**
 * 折叠步骤的规则(纯数据、零 React 依赖,服务端也可 import)。
 *
 * `foldSteps(items, budget)` 是「哪些步骤收进折叠行」的**唯一实现**:`Timeline variant="steps" fold` 只渲染它的输出,
 * 宿主不得自己再写一套折叠。`stepFoldBudget` 把容器宽度换算成可见步数;`pickStepParts` 选出步骤下展开时列出的明细。
 */
import { DEFAULT_ROOT_FONT_PX, remToPx, STEPS_FOLD_WIDE_REM } from "../breakpoint-scalars";

/** 步骤状态:`blocked` = 受阻(✕);`skipped` 不显示、不计数。 */
export type StepFoldState = "done" | "current" | "upcoming" | "blocked" | "skipped";

export interface StepFoldInput {
  key: string;
  /** 缺省 `upcoming`。 */
  state?: StepFoldState;
  /** `true` = 永不折叠(同当前 / 受阻),给宿主的旁注步骤等;不改变状态,也不计入在办数。 */
  keep?: boolean;
}

/** 折叠行里全是已完成 = `done`,全是未开始 = `upcoming`,两者都有(并行时夹在在办步骤之间)= `mixed`。 */
export type StepFoldGroup = "done" | "upcoming" | "mixed";

export type StepFoldSegment<T> =
  /** `index` = 在去掉 `skipped` 后的序号(0 起),用于节点编号与连接线。 */
  | { kind: "step"; item: T; index: number }
  /** `key` = `fold:<首项 key>`,同一段在重渲染间稳定;`indexes` 与 `items` 一一对应。 */
  | { kind: "fold"; key: string; group: StepFoldGroup; items: T[]; indexes: number[] };

export interface StepFoldResult<T> {
  segments: StepFoldSegment<T>[];
  /** 去掉 `skipped` 后的总步数。 */
  total: number;
  /** 收进折叠行的步数(0 = 没折)。 */
  foldedCount: number;
  /** `current` + `blocked` 的步数(「当前 N 个环节在办理」)。 */
  activeCount: number;
}

/** 可见步数档:手机 / 钉钉 3、窄容器(sm 侧滑)5、宽容器 7。 */
export const STEP_FOLD_BUDGET = { phone: 3, sm: 5, md: 7 } as const;

function stateOf(item: StepFoldInput): StepFoldState {
  return item.state ?? "upcoming";
}

/** 在办 = 当前或受阻:永不折叠、计入「当前 N 个环节在办理」、明细里排在最前。 */
export function isActiveStepState(state: StepFoldState | undefined): boolean {
  return state === "current" || state === "blocked";
}

/**
 * 保留顺序(越靠前越不会被折):
 * 1. 所有 `current` / `blocked` 与 `keep` 的步骤(永不折叠,哪怕超出预算);
 * 2. 第一个在办步骤之后的第一个 `upcoming`(下一步;没有在办步骤时 = 第一个 `upcoming`);
 * 3. 最后一个 `done`(刚完成的);
 * 4. 其余 `upcoming`,由近到远(远的先折);
 * 5. 其余 `done`,由近到远(最早的先折)。
 */
function keepOrder(states: StepFoldState[], kept: readonly boolean[]): { always: number[]; ranked: number[] } {
  const active: number[] = [];
  const done: number[] = [];
  const upcoming: number[] = [];
  states.forEach((state, i) => {
    if (isActiveStepState(state)) active.push(i);
    else if (state === "done") done.push(i);
    else upcoming.push(i);
  });
  // `keep` 只决定不折,不参与「下一步」「最后完成」的判定(那两条仍按状态算)。
  const always = states.map((_, i) => i).filter((i) => kept[i] || isActiveStepState(states[i]!));
  const firstActive = active.length > 0 ? active[0]! : -1;
  const next = upcoming.find((i) => i > firstActive) ?? upcoming[0];
  const lastDone = done[done.length - 1];
  const ranked: number[] = [];
  const push = (i: number | undefined) => {
    if (i !== undefined && !ranked.includes(i)) ranked.push(i);
  };
  push(next);
  push(lastDone);
  for (const i of upcoming) push(i);
  for (const i of [...done].reverse()) push(i);
  return { always, ranked };
}

function groupOf<T extends StepFoldInput>(items: T[]): StepFoldGroup {
  if (items.every((item) => stateOf(item) === "done")) return "done";
  if (items.every((item) => stateOf(item) === "upcoming")) return "upcoming";
  return "mixed";
}

/**
 * 按可见步数预算折叠步骤。`budget` = 可见步骤行数(不含折叠行);非有限值(`Infinity`)= 全部显示。
 * 总步数 ≤ 预算 + 1 时不折(折掉一步还要多占一行折叠行)。连续被折的步骤并成一段;只有一步的段直接显示该步(行数不变)。
 */
export function foldSteps<T extends StepFoldInput>(items: readonly T[], budget: number): StepFoldResult<T> {
  const visible = items.filter((item) => stateOf(item) !== "skipped");
  const states = visible.map(stateOf);
  const total = visible.length;
  const activeCount = states.filter(isActiveStepState).length;
  const all = (): StepFoldResult<T> => ({
    segments: visible.map((item, index) => ({ kind: "step", item, index })),
    total,
    foldedCount: 0,
    activeCount,
  });
  const limit = Number.isFinite(budget) ? Math.max(0, Math.floor(budget)) : Infinity;
  if (total <= limit + 1) return all();

  const { always, ranked } = keepOrder(states, visible.map((item) => item.keep === true));
  const keep = new Set(always);
  for (const i of ranked) {
    if (keep.size >= limit) break;
    keep.add(i);
  }

  const segments: StepFoldSegment<T>[] = [];
  let foldedCount = 0;
  let run: number[] = [];
  const flush = () => {
    if (run.length === 1) segments.push({ kind: "step", item: visible[run[0]!]!, index: run[0]! });
    else if (run.length > 1) {
      const runItems = run.map((i) => visible[i]!);
      segments.push({ kind: "fold", key: `fold:${runItems[0]!.key}`, group: groupOf(runItems), items: runItems, indexes: run });
      foldedCount += run.length;
    }
    run = [];
  };
  visible.forEach((item, index) => {
    if (keep.has(index)) {
      flush();
      segments.push({ kind: "step", item, index });
    } else run.push(index);
  });
  flush();
  return { segments, total, foldedCount, activeCount };
}

/**
 * 容器内容宽度(px)→ 可见步数:≤ 30rem(`STEPS_FOLD_WIDE_REM`,含边界)5 步,更宽 7 步。`phone` = 视口窄于 `VIEWPORT_SM_REM`(40rem,手机 / 钉钉)3 步;
 * 宽度未知(0,SSR / 未布局)按宽档,宁可少折。
 */
export function stepFoldBudget(widthPx: number, options: { phone?: boolean; rootFontPx?: number } = {}): number {
  if (options.phone) return STEP_FOLD_BUDGET.phone;
  if (!(widthPx > 0)) return STEP_FOLD_BUDGET.md;
  const wide = remToPx(STEPS_FOLD_WIDE_REM, options.rootFontPx ?? DEFAULT_ROOT_FONT_PX);
  return widthPx <= wide ? STEP_FOLD_BUDGET.sm : STEP_FOLD_BUDGET.md;
}

/** 步骤下明细(按车 / 按票)的状态;`blocked` 会让所属步骤标成受阻并默认展开。 */
export interface StepPartInput {
  key: string;
  state?: Exclude<StepFoldState, "skipped">;
}

/** 明细里有受阻的,步骤标记取受阻(最差状态);否则沿用步骤自己的状态。 */
export function stepStateWithParts(state: StepFoldState | undefined, parts?: readonly StepPartInput[]): StepFoldState {
  if (parts?.some((part) => part.state === "blocked")) return "blocked";
  return state ?? "upcoming";
}

/**
 * 展开明细时列哪几项(至多 `limit`,缺省 3):先在办 / 受阻(原顺序),再最近完成的(由后往前),再未开始的;
 * `hidden` = 没列出的项数(宿主据此给「更多」链接)。
 */
export function pickStepParts<T extends StepPartInput>(parts: readonly T[], limit = 3): { shown: T[]; hidden: number } {
  const active = parts.filter((part) => isActiveStepState(part.state));
  const done = parts.filter((part) => part.state === "done").reverse();
  const rest = parts.filter((part) => !active.includes(part) && !done.includes(part));
  const shown = [...active, ...done, ...rest].slice(0, Math.max(0, limit));
  return { shown, hidden: parts.length - shown.length };
}
