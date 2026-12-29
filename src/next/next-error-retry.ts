"use client";

/**
 * Next 错误页(`error.tsx` / `global-error.tsx`)的重试,结果直接交给 `AppErrorPage retry`。
 *
 * 先 `router.refresh()` 重取服务端组件,再 `reset()` 复位边界:只 `reset()` 是纯客户端重渲染,服务端段抛的错会原样再现。
 * 两步放进同一个 transition 一起提交;进行中 `busy`。
 */

import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";

export function useNextErrorRetry(reset: () => void): { onRetry: () => void; busy: boolean } {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const onRetry = useCallback(
    () =>
      startTransition(() => {
        router.refresh();
        reset();
      }),
    [router, reset],
  );
  return { onRetry, busy };
}
