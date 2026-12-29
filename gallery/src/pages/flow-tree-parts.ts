import type { IconGlyph } from "@easy-enterprise/ui/icons";
import type { FlowTreeBranch, FlowTreeIssue, FlowTreeSlot, FlowTreeStep } from "@easy-enterprise/ui/flow-tree";
import type { PersonTagItem } from "@easy-enterprise/ui/primitives/person-tag";

export type StepKind = "submit" | "review" | "handle" | "notify";
export type InsertKind = "review" | "handle" | "notify" | "fork";

/** 步骤类型的唯一图标与标签映射:卡片标题区与插入菜单共用同一套字形。 */
export const STEP_KIND_MAP: Readonly<Record<StepKind, { readonly typeLabel: string; readonly glyph: IconGlyph }>> = {
  submit: { typeLabel: "提交", glyph: "file" },
  review: { typeLabel: "复核", glyph: "userCheck" },
  handle: { typeLabel: "处理", glyph: "squarePen" },
  notify: { typeLabel: "通知", glyph: "send" },
};

/** 插入菜单项定义:步骤类复用 STEP_KIND_MAP 字形,分叉使用 gitBranch。 */
export const INSERT_MENU_SPECS: readonly {
  readonly kind: InsertKind;
  readonly label: string;
  readonly glyph: IconGlyph;
}[] = [
  { kind: "review", label: "复核步骤", glyph: STEP_KIND_MAP.review.glyph },
  { kind: "handle", label: "处理步骤", glyph: STEP_KIND_MAP.handle.glyph },
  { kind: "notify", label: "通知步骤", glyph: STEP_KIND_MAP.notify.glyph },
  { kind: "fork", label: "条件分支", glyph: "gitBranch" },
];

function makeStep(
  id: string,
  label: string,
  kind: StepKind,
  flags?: { readonly pinned?: boolean; readonly terminal?: boolean },
): FlowTreeStep {
  const { typeLabel, glyph } = STEP_KIND_MAP[kind];
  return {
    id,
    label,
    ...flags,
    icon: glyph,
    typeLabel,
  };
}

export interface StepMeta {
  /** 设计态规则文案(一到两行短句),不含办理状态。 */
  readonly rules?: readonly string[];
  /** 人员标签:设计态不带状态,办理态(并行示例)带处理状态。 */
  readonly people?: readonly PersonTagItem[];
}

export interface FlowTreeDemoState {
  readonly steps: readonly FlowTreeStep[];
  readonly meta: Readonly<Record<string, StepMeta>>;
  readonly seq: number;
}

export type FlowTreeDemoAction =
  | { readonly type: "insert"; readonly slot: FlowTreeSlot; readonly kind: InsertKind }
  | { readonly type: "remove"; readonly id: string }
  | { readonly type: "moveBranch"; readonly branchId: string; readonly delta: -1 | 1 }
  | { readonly type: "addBranch"; readonly forkId: string }
  | { readonly type: "reset" };

export interface OutlineEntry {
  readonly id: string;
  readonly label: string;
  readonly kind: "step" | "fork" | "branch";
  readonly depth: number;
  readonly pinned?: boolean;
  readonly terminal?: boolean;
}

export interface ItemSummary {
  readonly id: string;
  readonly label: string;
  readonly kind: "step" | "fork" | "branch";
  readonly pinned: boolean;
  readonly terminal: boolean;
  readonly childCount: number;
}

export const INITIAL_REPAIR_STEPS: readonly FlowTreeStep[] = [
  makeStep("step-submit", "提交报修", "submit", { pinned: true }),
  makeStep("step-register", "登记", "handle"),
  {
    id: "fork-cost",
    label: "条件分支",
    ordered: true,
    branches: [
      {
        id: "br-high",
        label: "费用 ≥ 5000",
        steps: [
          makeStep("step-dept", "部门复核", "review"),
          {
            id: "fork-mode",
            label: "处理方式",
            branches: [
              {
                id: "br-internal",
                label: "自行维修",
                steps: [
                  makeStep("step-parts", "备件出库", "handle"),
                  makeStep("step-repair", "现场维修", "handle"),
                ],
              },
              {
                id: "br-vendor",
                label: "服务商维修",
                steps: [makeStep("step-vendor-end", "转服务商", "handle", { terminal: true })],
              },
            ],
          },
          makeStep("step-finance", "财务核准", "review"),
        ],
      },
      {
        id: "br-mid",
        label: "费用 ≥ 1000",
        steps: [
          makeStep("step-lead", "主管确认", "review"),
          makeStep("step-dispatch", "派单维修", "handle"),
        ],
      },
      {
        id: "br-other",
        label: "其他情况",
        pinned: true,
        steps: [makeStep("step-quick", "快速处理", "handle")],
      },
    ],
  },
  makeStep("step-feedback", "完工通知", "notify"),
];

export const INITIAL_REPAIR_META: Readonly<Record<string, StepMeta>> = {
  "step-submit": { rules: ["全体员工可发起"] },
  "step-register": { rules: ["行政组任一人登记", "24 小时后提醒"] },
  "step-dept": {
    people: [
      { key: "d-1", name: "李四" },
      { key: "d-2", name: "王小明" },
      { key: "d-3", name: "赵六" },
    ],
    rules: ["三人会签"],
  },
  "step-parts": { rules: ["仓库组任一人处理"] },
  "step-repair": { rules: ["维修班组按工单处理", "超时 48 小时提醒"] },
  "step-vendor-end": { rules: ["转外协服务商跟进"] },
  "step-finance": { people: [{ key: "f-1", name: "吴九" }], rules: ["财务负责人核准"] },
  "step-lead": { rules: ["直属主管"] },
  "step-dispatch": { rules: ["值班工程师接单"] },
  "step-quick": { rules: ["行政组任一人处理"] },
  "step-feedback": { rules: ["抄送发起人与直属主管"] },
};

export const INITIAL_REPAIR_STATE: FlowTreeDemoState = {
  steps: INITIAL_REPAIR_STEPS,
  meta: INITIAL_REPAIR_META,
  seq: 1,
};

export const REPAIR_ISSUES: Readonly<Record<string, FlowTreeIssue>> = {
  "step-finance": { tone: "error", message: "未配置备选核准人" },
  "step-parts": { tone: "warning", message: "建议开启库存不足提醒" },
  "br-mid": { tone: "warning", message: "条件区间未设上限" },
};

export const REPAIR_HIGHLIGHT_IDS: ReadonlySet<string> = new Set([
  "step-submit",
  "step-register",
  "br-high",
  "step-dept",
  "br-internal",
  "step-parts",
  "step-repair",
  "step-finance",
  "step-feedback",
]);

const INSERT_STEP_DEFAULTS: Readonly<
  Record<Exclude<InsertKind, "fork">, { readonly prefix: string; readonly rule: string }>
> = {
  review: { prefix: "复核步骤", rule: "直属主管复核" },
  handle: { prefix: "处理步骤", rule: "指定组任一人处理" },
  notify: { prefix: "通知步骤", rule: "抄送发起人" },
};

function makeInsertedStep(kind: InsertKind, seq: number): { step: FlowTreeStep; meta: Record<string, StepMeta> } {
  if (kind === "fork") {
    const forkId = `fork-added-${seq}`;
    const brA = `br-added-${seq}-a`;
    const brB = `br-added-${seq}-b`;
    const stepA = `step-added-${seq}-a`;
    return {
      step: {
        id: forkId,
        label: `条件分支 ${seq}`,
        branches: [
          { id: brA, label: "条件 1", steps: [makeStep(stepA, `复核步骤 ${seq}`, "review")] },
          { id: brB, label: "其他情况", pinned: true, steps: [] },
        ],
      },
      meta: { [stepA]: { rules: ["部门负责人复核"] } },
    };
  }
  const id = `step-added-${seq}`;
  const preset = INSERT_STEP_DEFAULTS[kind];
  return {
    step: makeStep(id, `${preset.prefix} ${seq}`, kind),
    meta: { [id]: { rules: [preset.rule] } },
  };
}

function insertIntoSequence(
  steps: readonly FlowTreeStep[],
  slot: FlowTreeSlot,
  nextStep: FlowTreeStep,
  currentBranchId: string | null,
): readonly FlowTreeStep[] {
  if (slot.branchId === currentBranchId) {
    const index = Math.max(0, Math.min(slot.index, steps.length));
    return [...steps.slice(0, index), nextStep, ...steps.slice(index)];
  }
  return steps.map((step) => {
    if (!step.branches) return step;
    return {
      ...step,
      branches: step.branches.map((branch) => ({
        ...branch,
        steps: insertIntoSequence(branch.steps, slot, nextStep, branch.id),
      })),
    };
  });
}

function removeFromSequence(steps: readonly FlowTreeStep[], targetId: string): readonly FlowTreeStep[] {
  const result: FlowTreeStep[] = [];
  for (const step of steps) {
    if (step.id === targetId && !step.pinned) continue;
    if (!step.branches) {
      result.push(step);
      continue;
    }
    const nextBranches = step.branches
      .filter((branch) => !(branch.id === targetId && !branch.pinned))
      .map((branch) => ({ ...branch, steps: removeFromSequence(branch.steps, targetId) }));
    if (nextBranches.length === 0) continue;
    result.push({ ...step, branches: nextBranches });
  }
  return result;
}

function swapBranch(branches: readonly FlowTreeBranch[], branchId: string, delta: -1 | 1): readonly FlowTreeBranch[] {
  const index = branches.findIndex((branch) => branch.id === branchId);
  if (index === -1) return branches;
  const target = index + delta;
  if (target < 0 || target >= branches.length) return branches;
  if (branches[index]!.pinned || branches[target]!.pinned) return branches;
  const copy = [...branches];
  [copy[index], copy[target]] = [copy[target]!, copy[index]!];
  return copy;
}

function moveBranchInSequence(
  steps: readonly FlowTreeStep[],
  branchId: string,
  delta: -1 | 1,
): readonly FlowTreeStep[] {
  return steps.map((step) => {
    if (!step.branches) return step;
    const moved = swapBranch(step.branches, branchId, delta);
    return {
      ...step,
      branches: moved.map((branch) => ({
        ...branch,
        steps: moveBranchInSequence(branch.steps, branchId, delta),
      })),
    };
  });
}

function addBranchToFork(
  steps: readonly FlowTreeStep[],
  forkId: string,
  newBranch: FlowTreeBranch,
): readonly FlowTreeStep[] {
  return steps.map((step) => {
    if (!step.branches) return step;
    if (step.id === forkId) {
      const pinnedIndex = step.branches.findIndex((branch) => branch.pinned);
      const insertAt = pinnedIndex === -1 ? step.branches.length : pinnedIndex;
      const nextBranches = [
        ...step.branches.slice(0, insertAt),
        newBranch,
        ...step.branches.slice(insertAt),
      ];
      return { ...step, branches: nextBranches };
    }
    return {
      ...step,
      branches: step.branches.map((branch) => ({
        ...branch,
        steps: addBranchToFork(branch.steps, forkId, newBranch),
      })),
    };
  });
}

/** 流程树演示用的纯 reducer:支持插入步骤/分叉、删除、分支移位、在固定分支左侧新增分支。 */
export function flowTreeReducer(state: FlowTreeDemoState, action: FlowTreeDemoAction): FlowTreeDemoState {
  switch (action.type) {
    case "reset":
      return INITIAL_REPAIR_STATE;
    case "insert": {
      const created = makeInsertedStep(action.kind, state.seq);
      return {
        steps: insertIntoSequence(state.steps, action.slot, created.step, null),
        meta: { ...state.meta, ...created.meta },
        seq: state.seq + 1,
      };
    }
    case "remove":
      return { ...state, steps: removeFromSequence(state.steps, action.id) };
    case "moveBranch":
      return { ...state, steps: moveBranchInSequence(state.steps, action.branchId, action.delta) };
    case "addBranch": {
      const branchId = `br-added-${state.seq}`;
      const stepId = `step-branch-${state.seq}`;
      const newBranch: FlowTreeBranch = {
        id: branchId,
        label: `条件 ${state.seq}`,
        steps: [makeStep(stepId, `分支处理 ${state.seq}`, "handle")],
      };
      return {
        steps: addBranchToFork(state.steps, action.forkId, newBranch),
        meta: { ...state.meta, [stepId]: { rules: ["指定组任一人处理"] } },
        seq: state.seq + 1,
      };
    }
  }
}

export function flattenOutline(steps: readonly FlowTreeStep[], depth = 0): OutlineEntry[] {
  const entries: OutlineEntry[] = [];
  for (const step of steps) {
    if (step.branches) {
      entries.push({ id: step.id, label: step.label, kind: "fork", depth, pinned: step.pinned });
      for (const branch of step.branches) {
        entries.push({ id: branch.id, label: branch.label, kind: "branch", depth: depth + 1, pinned: branch.pinned });
        entries.push(...flattenOutline(branch.steps, depth + 2));
      }
    } else {
      entries.push({
        id: step.id,
        label: step.label,
        kind: "step",
        depth,
        pinned: step.pinned,
        terminal: step.terminal,
      });
    }
  }
  return entries;
}

export function findItemSummary(steps: readonly FlowTreeStep[], id: string | null): ItemSummary | null {
  if (!id) return null;
  for (const step of steps) {
    if (step.id === id) {
      return {
        id: step.id,
        label: step.label,
        kind: step.branches ? "fork" : "step",
        pinned: Boolean(step.pinned),
        terminal: Boolean(step.terminal),
        childCount: step.branches ? step.branches.length : 0,
      };
    }
    if (!step.branches) continue;
    for (const branch of step.branches) {
      if (branch.id === id) {
        return {
          id: branch.id,
          label: branch.label,
          kind: "branch",
          pinned: Boolean(branch.pinned),
          terminal: false,
          childCount: branch.steps.length,
        };
      }
      const nested = findItemSummary(branch.steps, id);
      if (nested) return nested;
    }
  }
  return null;
}

const LARGE_BRANCH_SPECS: readonly { readonly label: string; readonly count: number; readonly pinned?: boolean }[] = [
  { label: "华东片区", count: 5 },
  { label: "华北片区", count: 4 },
  { label: "华南片区", count: 5 },
  { label: "西南片区", count: 4 },
  { label: "西北片区", count: 4 },
  { label: "其他片区", count: 4, pinned: true },
];

const LARGE_STEP_SPECS: readonly {
  readonly name: string;
  readonly kind: StepKind;
  readonly rule: string;
}[] = [
  { name: "受理核验", kind: "review", rule: "片区调度核验" },
  { name: "方案评估", kind: "review", rule: "技术负责人复核" },
  { name: "备件调拨", kind: "handle", rule: "仓库组任一人处理" },
  { name: "现场实施", kind: "handle", rule: "片区运维组处理" },
  { name: "完工通知", kind: "notify", rule: "抄送发起人" },
];

/** 生成 30 个步骤、6 条并排分支的大规模演示流程(设计态简短规则)。 */
export function buildLargeFlow(): { readonly steps: readonly FlowTreeStep[]; readonly meta: Readonly<Record<string, StepMeta>> } {
  const meta: Record<string, StepMeta> = {
    "large-start": { rules: ["全体员工可发起"] },
    "large-triage": { rules: ["调度组任一人分派"] },
    "large-audit": { rules: ["质检组任一人复核"] },
    "large-archive": { rules: ["抄送发起人并归档"] },
  };
  const branches: FlowTreeBranch[] = LARGE_BRANCH_SPECS.map((spec, bIndex) => {
    const branchSteps: FlowTreeStep[] = [];
    for (let sIndex = 0; sIndex < spec.count; sIndex++) {
      const id = `large-s-${bIndex + 1}-${sIndex + 1}`;
      const stepSpec = LARGE_STEP_SPECS[sIndex] ?? { name: `处理步骤 ${sIndex + 1}`, kind: "handle" as const, rule: "指定组处理" };
      branchSteps.push(makeStep(id, `${spec.label} · ${stepSpec.name}`, stepSpec.kind));
      meta[id] = { rules: [stepSpec.rule] };
    }
    return { id: `large-br-${bIndex + 1}`, label: spec.label, pinned: spec.pinned, steps: branchSteps };
  });
  const steps: readonly FlowTreeStep[] = [
    makeStep("large-start", "提交报修", "submit", { pinned: true }),
    makeStep("large-triage", "分派", "handle"),
    { id: "large-fork", label: "所在片区", branches },
    makeStep("large-audit", "质量复核", "review"),
    makeStep("large-archive", "归档通知", "notify"),
  ];
  return { steps, meta };
}

export const PARALLEL_FLOW_STEPS: readonly FlowTreeStep[] = [
  makeStep("par-start", "提交领用申请", "submit", { pinned: true }),
  {
    id: "par-fork",
    label: "并行分支",
    branches: [
      { id: "par-br-asset", label: "资产登记", steps: [makeStep("par-s-asset", "登记资产台账", "handle")] },
      { id: "par-br-it", label: "环境准备", steps: [makeStep("par-s-it", "配置网络与账号", "handle")] },
      { id: "par-br-wh", label: "物资出库", steps: [makeStep("par-s-wh", "仓库领料出库", "handle")] },
    ],
  },
  makeStep("par-end", "领取确认", "notify", { terminal: true }),
];

/** 并行示例展示办理中的流程:人员标签带实时处理状态。 */
export const PARALLEL_FLOW_META: Readonly<Record<string, StepMeta>> = {
  "par-start": { people: [{ key: "pp-1", name: "张三", status: { label: "已提交", tone: "success" } }] },
  "par-s-asset": { people: [{ key: "pp-2", name: "李四", status: { label: "已通过", tone: "success" } }] },
  "par-s-it": { people: [{ key: "pp-3", name: "王小明", status: { label: "处理中", tone: "progress" } }] },
  "par-s-wh": { people: [{ key: "pp-4", name: "赵六", status: { label: "待处理", tone: "warning" } }] },
  "par-end": { people: [{ key: "pp-5", name: "张三", status: { label: "待确认", tone: "muted" } }] },
};
