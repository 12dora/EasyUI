/**
 * 通知已读事件的同页广播:通知页等顶栏之外的地方标了已读,顶栏铃铛据此乐观更新。纯逻辑,不依赖 React。
 */

import type { EnterpriseShellNotificationReadEvent } from "./types";

export interface NotificationReadChannel {
  publish: (event: EnterpriseShellNotificationReadEvent) => void;
  subscribe: (listener: (event: EnterpriseShellNotificationReadEvent) => void) => () => void;
}

export function createNotificationReadChannel(): NotificationReadChannel {
  const listeners = new Set<(event: EnterpriseShellNotificationReadEvent) => void>();
  return {
    publish: (event) => { for (const listener of [...listeners]) listener(event); },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
