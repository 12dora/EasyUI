/**
 * 组件类型上的静态标记:父组件按子元素的 `type` 读约定(不渲染、不看 DOM)。
 * 标记挂在组件函数 / 对象上;`memo` / `forwardRef` 包装件沿 `.type` / `.render` 链读到里面那一层。
 * 宿主自写的函数组件包装库组件时不会继承,要自己挂。纯数据、零依赖。
 */

/** 包装链(memo → `.type`,forwardRef → `.render`)最多读几层,防止异常对象成环。 */
const MAX_WRAPPER_DEPTH = 8;

function isMarkable(value: unknown): value is Record<string, unknown> {
  return typeof value === "function" || (typeof value === "object" && value !== null);
}

/** 给组件挂标记;返回同一个组件(类型不变),调用处加 PURE 注解即可摇树。 */
export function withComponentTrait<C extends object>(component: C, key: string, value: unknown): C {
  return Object.assign(component, { [key]: value });
}

/** 组件类型上 `key` 的标记值(穿过 memo / forwardRef 包装);没有时 undefined。 */
export function componentTraitOf(type: unknown, key: string): unknown {
  let current: unknown = type;
  for (let depth = 0; depth < MAX_WRAPPER_DEPTH && isMarkable(current); depth += 1) {
    const mark = current[key];
    if (mark !== undefined) return mark;
    current = current.type ?? current.render;
  }
  return undefined;
}
