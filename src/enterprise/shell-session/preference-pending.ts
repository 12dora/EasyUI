/**
 * 账户偏好的乐观写回:一份在途 / 刚完成的值何时还能盖在身份上。纯函数。
 */

export interface PendingPreference<V> {
  /** 发起时的身份对象(引用):完成后的乐观值只维持到下一次身份刷新换了对象为止。 */
  identity: object;
  accountId: string;
  locale: string;
  generation: number;
  value: V;
  saving: boolean;
}

export interface PreferenceContext<V> {
  identity: object;
  accountId: string;
  locale: string;
  generation: number;
  /** 身份里的值(无乐观值时显示它)。 */
  stored: V;
}

function applicable<V>(pending: PendingPreference<V>, context: PreferenceContext<V>): boolean {
  if (pending.generation !== context.generation || pending.locale !== context.locale) return false;
  if (pending.accountId !== context.accountId) return false;
  return pending.saving || pending.identity === context.identity;
}

/** 当前该显示的档位与是否在写回。换人、换语言、会话代数变了,乐观值一律作废。 */
export function resolvePreference<V>(pending: PendingPreference<V> | null, context: PreferenceContext<V>): { value: V; saving: boolean } {
  if (!pending || !applicable(pending, context)) return { value: context.stored, saving: false };
  return { value: pending.value, saving: pending.saving };
}
