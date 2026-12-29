"use client";

import { useRef, useState } from "react";
import { AppErrorState } from "../primitives/app-error-state";
import { Button } from "../primitives/button";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { SHELL_UNAVAILABLE_LABEL_CATALOG, type EnterpriseShellUnavailableLabels } from "./shell-unavailable-labels";

export { SHELL_UNAVAILABLE_LABEL_CATALOG, type EnterpriseShellUnavailableLabels } from "./shell-unavailable-labels";

/**
 * 冷启动不可达整页:屏幕上还没有身份,认证服务又连不上(`useShellIdentity().unavailable` 非 null)。
 *
 * 凭据没动,主动作是「重试」:后端重启或网络抖动过去之后点一下(会话也会在 `online` 与退避定时器上自动重试)
 * 就按首次加载继续;重试遇到 401 由会话照常踢回登录页。永久性失败(403、答复不是 JSON、被重定向成 HTML、
 * 一直 5xx)重试不会好,所以给了 `onSignOut` 时另有次要动作「返回登录」—— 宿主接 `session.signOut("unavailable")`。
 * 外壳在 `!identity` 分支里先判它、再画骨架;不经 `EnterpriseAppFrame` 的整页框架(考试、打印、钉钉 H5)
 * 同样直接渲染本组件,或用 `unavailable.retry` 画自己的同类画面。
 */

export interface EnterpriseShellUnavailableProps {
  /** 一般直接传 `unavailable.retry`;在这次重取落定时 resolve,期间按钮转圈、不可重入。 */
  onRetry: () => Promise<void> | void;
  /** 次要动作「返回登录」;一般传 `() => session.signOut("unavailable")`。不给则不显示。 */
  onSignOut?: () => void;
  /** 界面语言,决定缺省文案;缺省跟随 `UiLocaleProvider`,再缺省 zh-CN。 */
  locale?: UiLocale;
  /** 逐键覆盖 `SHELL_UNAVAILABLE_LABEL_CATALOG`。 */
  labels?: Partial<EnterpriseShellUnavailableLabels>;
  /** 整页测试标识;子部件为 `${testId}-state` / `${testId}-retry` / `${testId}-sign-out`。缺省 `shell-unavailable`。 */
  testId?: string;
}

function noop() {}

/** 重试的忙态与防重入:在途期间再点不重复发起;已点「返回登录」后两个按钮都不再响应。 */
function useActions(onRetry: () => Promise<void> | void, onSignOut: (() => void) | undefined) {
  const [retrying, setRetrying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef({ retrying: false, leaving: false });
  const retry = () => {
    if (busy.current.retrying || busy.current.leaving) return;
    busy.current.retrying = true;
    setRetrying(true);
    void Promise.resolve()
      .then(onRetry)
      .then(noop, noop)
      .finally(() => {
        busy.current.retrying = false;
        setRetrying(false);
      });
  };
  const signOut = () => {
    if (!onSignOut || busy.current.leaving) return;
    busy.current.leaving = true;
    setLeaving(true);
    onSignOut();
  };
  return { retrying, leaving, retry, signOut };
}

export function EnterpriseShellUnavailable({ onRetry, onSignOut, locale, labels, testId = "shell-unavailable" }: EnterpriseShellUnavailableProps) {
  const text = useDefaultLabels(SHELL_UNAVAILABLE_LABEL_CATALOG, labels, locale);
  const { retrying, leaving, retry, signOut } = useActions(onRetry, onSignOut);
  return (
    <main className="easy-workspace flex min-h-dvh items-center justify-center overflow-y-auto bg-paper px-4 py-16" data-test-id={testId}>
      <AppErrorState
        kind="unreachable"
        size="page"
        title={text.title}
        description={text.body}
        testId={`${testId}-state`}
        actions={(
          <>
            <Button type="button" variant="primary" busy={retrying} onClick={retry} testId={`${testId}-retry`}>
              {text.retry}
            </Button>
            {onSignOut ? (
              <Button type="button" variant="ghost" busy={leaving} onClick={signOut} testId={`${testId}-sign-out`}>
                {text.signOut}
              </Button>
            ) : null}
          </>
        )}
      />
    </main>
  );
}
