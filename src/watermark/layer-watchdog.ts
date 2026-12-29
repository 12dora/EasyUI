/**
 * 水印层看门狗的共用部分(明水印 `visible-watchdog.ts` 与隐水印 `invisible-layers.ts` 共用,一处定义):
 * 触发方式、「计算样式把层藏起」的判定、「同一原因只报一次直到恢复完好」的状态机。
 * 不依赖 React / antd / 编码器:隐水印的懒加载分包可以直接引它。
 *
 * 触发:启动时查一次;之后由 MutationObserver(调用方给出要观察的节点与选项,`relevant` 再筛掉与本层无关的变动)、
 * 页面回到前台(`visibilitychange`)触发,并辅以 `fallbackMs` 兜底复查(页面在后台时暂停)。
 * 恢复本身也会改 DOM:恢复期间断开观察、恢复后重新挂到(可能已换掉的)节点上。
 * 恢复后状态未改变时避免重复重建循环,直到层完好、原因变化,或兜底 / 回到前台时再试一次——两个看门狗共处时也不会互相唤醒。
 * 撤销后(含 `onTamper` 里同步撤销)不再恢复、不再重新观察。
 */
import type { WatermarkTamperReason } from "./types";

/** 兜底复查周期(ms)。 */
export const LAYER_WATCHDOG_FALLBACK_MS = 30_000;

/** 一个观察目标:节点 + MutationObserver 选项。 */
export type ObservedTarget = readonly [Node, MutationObserverInit];

export interface LayerWatchdogInput {
  /** 层的篡改情况;完好 null;`undefined` = 本次不查(如宿主已撤掉包裹层)。 */
  inspect: () => WatermarkTamperReason | null | undefined;
  /** 把层放回 / 重挂。 */
  restore: () => void;
  /** 当前要观察的节点(恢复后重新取:层可能已换成新节点)。 */
  targets: () => readonly ObservedTarget[];
  /** 这条变动是否与本层有关;不给 = 都有关。一批变动里有一条有关才查。 */
  relevant?: (record: MutationRecord) => boolean;
  onTamper?: (reason: WatermarkTamperReason) => void;
  /** 慢速兜底周期(ms);不给 = 只靠观察与回到前台。 */
  fallbackMs?: number;
}

/** 变动记录里是否移走了 `node`。 */
export function removedNode(record: MutationRecord, node: Node): boolean {
  return Array.prototype.includes.call(record.removedNodes, node);
}

function pageHidden(): boolean {
  return document.visibilityState === "hidden";
}

/** 兜底定时器:页面在后台时停、回到前台再开。 */
function fallbackTimer(run: () => void, fallbackMs: number | undefined) {
  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    start() {
      if (fallbackMs && timer === null && !pageHidden()) timer = setInterval(run, fallbackMs);
    },
    stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
    },
  };
}

/** 启动看门狗(启动时先查一次);返回撤掉观察、监听与兜底定时器的函数。 */
export function startLayerWatchdog({ inspect, restore, targets, relevant, onTamper, fallbackMs }: LayerWatchdogInput): () => void {
  const report = createTamperReporter(onTamper);
  let stopped = false;
  // 恢复过仍在的原因(页面样式一直藏着):同一原因不再重建
  let stuck: WatermarkTamperReason | null = null;
  const observer =
    typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          if (!relevant || records.some(relevant)) run();
        })
      : null;
  const arm = () => {
    for (const [node, options] of targets()) observer?.observe(node, options);
  };
  function check() {
    const reason = inspect();
    if (reason === undefined || reason === stuck) return;
    report(reason);
    if (reason === null || stopped) return;
    restore();
    // 恢复后立即复查:完好则清零(下次篡改再报);仍藏着则保持「已报」,记为恢复无效
    stuck = inspect() ?? null;
    report(stuck);
  }
  function run() {
    if (stopped) return;
    observer?.disconnect();
    try {
      check();
    } finally {
      if (!stopped) arm();
    }
  }
  // 兜底与回到前台:恢复无效的原因也再试一次(至多每个周期一次,不会自激)
  const recheck = () => {
    stuck = null;
    run();
  };
  const timer = fallbackTimer(recheck, fallbackMs);
  const onVisibility = () => {
    if (pageHidden()) return timer.stop();
    recheck();
    // recheck 里 onTamper 可能同步撤销:撤销后不能再开兜底定时器
    if (!stopped) timer.start();
  };
  document.addEventListener("visibilitychange", onVisibility);
  timer.start();
  run();
  return () => {
    stopped = true;
    observer?.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    timer.stop();
  };
}

/** 计算样式是否把层藏起:display:none / visibility:hidden / opacity:0。 */
export function hiddenByComputedStyle(element: Element): boolean {
  const style = getComputedStyle(element);
  // 计算样式的 opacity 恒为数字串;空串(取不到)不算藏起
  return style.display === "none" || style.visibility === "hidden" || (style.opacity !== "" && Number(style.opacity) === 0);
}

/**
 * 篡改上报状态机:`check(reason)` 同一原因连续出现只回调一次;`check(null)`(层完好)清零,之后再出现才再报。
 * 返回是否发现了篡改(调用方据此恢复层)。
 */
export function createTamperReporter(onTamper: ((reason: WatermarkTamperReason) => void) | undefined): (reason: WatermarkTamperReason | null) => boolean {
  let reported: WatermarkTamperReason | null = null;
  return (reason) => {
    if (reason !== null && reason !== reported) onTamper?.(reason);
    reported = reason;
    return reason !== null;
  };
}
