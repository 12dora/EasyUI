/**
 * 演示模式开关(纯函数)。
 *
 * 为什么不在库里读 process.env:`NEXT_PUBLIC_*` 只有在宿主源码里写成字面量
 * `process.env.NEXT_PUBLIC_DEMO_MODE` 才会被打包器内联,放进依赖包里读到的永远是 undefined。
 * 所以由宿主在调用点传入:`isDemoMode(process.env.NEXT_PUBLIC_DEMO_MODE)`。
 */
export function isDemoMode(flag?: string | boolean | null): boolean {
  if (typeof flag === "boolean") return flag;
  return flag === "true" || flag === "1";
}
