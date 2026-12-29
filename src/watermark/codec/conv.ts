/**
 * 卷积码(约束长度 CONV_K,码率 1/n,生成多项式 CONV_GENERATORS)+ 软判决 Viterbi。
 * 软值约定:正 = 更像 0,负 = 更像 1,0 = 删除(该位没取到样本)。
 */
import { CONV_GENERATORS, CONV_K, TAIL_BITS } from "./constants";

const STATES = 1 << (CONV_K - 1);
const STATE_MASK = STATES - 1;
const REG_MASK = (1 << CONV_K) - 1;
const RATE = CONV_GENERATORS.length;

function parity(value: number): number {
  let v = value;
  v ^= v >> 8;
  v ^= v >> 4;
  v ^= v >> 2;
  v ^= v >> 1;
  return v & 1;
}

/** 移位寄存器(含新输入位)→ n 个输出位,预先算好 2^K 种(按 reg × RATE + k 存)。 */
const OUTPUTS = new Uint8Array((REG_MASK + 1) * RATE);
for (let reg = 0; reg <= REG_MASK; reg++) {
  CONV_GENERATORS.forEach((g, k) => (OUTPUTS[reg * RATE + k] = parity(reg & g)));
}

/** 信息位 → 追加尾比特归零后编码,输出 RATE ×(n + TAIL_BITS)位。 */
export function convEncode(info: Uint8Array): Uint8Array {
  const steps = info.length + TAIL_BITS;
  const out = new Uint8Array(steps * RATE);
  let state = 0;
  for (let t = 0; t < steps; t++) {
    const bit = t < info.length ? info[t]! & 1 : 0;
    const reg = ((state << 1) | bit) & REG_MASK;
    for (let k = 0; k < RATE; k++) out[t * RATE + k] = OUTPUTS[reg * RATE + k]!;
    state = reg & STATE_MASK;
  }
  return out;
}

/** 软判决 Viterbi:输入 RATE × steps 个软值,尾比特强制回零态,返回去掉尾比特的信息位。 */
export function viterbiDecode(soft: Float32Array | Float64Array): Uint8Array {
  const steps = Math.floor(soft.length / RATE);
  const decisions = new Uint8Array(steps * STATES);
  let metric = new Float64Array(STATES).fill(-Infinity);
  let next = new Float64Array(STATES);
  metric[0] = 0;
  const branch = new Float64Array(REG_MASK + 1);
  for (let t = 0; t < steps; t++) {
    branchMetrics(branch, soft, t * RATE);
    acsStep(metric, next, decisions.subarray(t * STATES, (t + 1) * STATES), branch);
    const tmp = metric;
    metric = next;
    next = tmp;
  }
  return traceback(decisions, steps).subarray(0, Math.max(0, steps - TAIL_BITS));
}

/** 每种寄存器取值的分支度量 = Σ ±软值(输出 0 取正)。 */
function branchMetrics(branch: Float64Array, soft: Float32Array | Float64Array, offset: number): void {
  for (let reg = 0; reg <= REG_MASK; reg++) {
    let m = 0;
    for (let k = 0; k < RATE; k++) m += OUTPUTS[reg * RATE + k] ? -soft[offset + k]! : soft[offset + k]!;
    branch[reg] = m;
  }
}

/** 加-比-选:新状态 ns 的两个前驱 = (ns >> 1) | (b << (K − 2)),b 记入 decisions。 */
function acsStep(metric: Float64Array, next: Float64Array, decisions: Uint8Array, branch: Float64Array): void {
  for (let ns = 0; ns < STATES; ns++) {
    const bit = ns & 1;
    const p0 = ns >> 1;
    const p1 = p0 | (1 << (CONV_K - 2));
    const m0 = metric[p0]! + branch[((p0 << 1) | bit) & REG_MASK]!;
    const m1 = metric[p1]! + branch[((p1 << 1) | bit) & REG_MASK]!;
    next[ns] = m1 > m0 ? m1 : m0;
    decisions[ns] = m1 > m0 ? 1 : 0;
  }
}

function traceback(decisions: Uint8Array, steps: number): Uint8Array {
  const bits = new Uint8Array(steps);
  let state = 0;
  for (let t = steps - 1; t >= 0; t--) {
    bits[t] = state & 1;
    state = (state >> 1) | (decisions[t * STATES + state]! << (CONV_K - 2));
  }
  return bits;
}
