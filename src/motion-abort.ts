/**
 * 吞掉 WAAPI `Animation.cancel()` 产生的 AbortError。
 *
 * 规范里 cancel() 会让当前 `finished` 以 AbortError 拒绝,浏览器把它标成已处理;happy-dom 20.14+
 * 不标,于是 motion 在动画结束 / 卸载时内部调用的 cancel() 会冒出 unhandled rejection,宿主测试被红。
 * motion 内部直接调 `animation.cancel()`,组件层包不到,所以补在 `Animation.prototype.cancel` 上:
 * 先挂 catch 再调原方法;只吞 AbortError,其余原因仍通过 queueMicrotask 抛出,不掩盖真错误。
 * 以构造器为键幂等(测试桩 / 后加载的 polyfill 仍能被补);没有 `Animation`(SSR / 旧 happy-dom)时空操作。
 * 触发安装的是同步入口 `motion-policy`(useMotion 等所有动效消费者必经)与 `motion-runtime-loader`,以及直接引 `motion/react` 的模块;
 * 本文件不依赖 motion,可放进首屏同步包。宿主无需再写 setupFiles 补丁。
 */
type AnimationCtor = { prototype: Animation };

const patched = new WeakSet<AnimationCtor>();

function isAbortError(reason: unknown): boolean {
  return typeof reason === "object" && reason !== null && (reason as { name?: unknown }).name === "AbortError";
}

function rethrowLater(reason: unknown): void {
  queueMicrotask(() => {
    throw reason;
  });
}

/** 安装(幂等)。导出给需要在自定义环境里手动触发的宿主 / 测试。 */
export function installMotionCancelCatch(): void {
  const Ctor = (globalThis as { Animation?: AnimationCtor }).Animation;
  if (!Ctor || patched.has(Ctor)) return;
  patched.add(Ctor);
  const cancel = Ctor.prototype.cancel;
  Ctor.prototype.cancel = function patchedCancel(this: Animation): void {
    // polyfill / 旧引擎的实例可能没有 finished(或不是 Promise):跳过挂 catch,cancel 照常执行
    (this as { finished?: Promise<unknown> }).finished?.catch?.((reason: unknown) => {
      if (!isAbortError(reason)) rethrowLater(reason);
    });
    cancel.call(this);
  };
}

installMotionCancelCatch();
