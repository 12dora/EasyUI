/** 钉钉免登界面行为测试的共用假适配器与常量(不进任何入口)。 */
import { vi } from "vitest";

import { DINGTALK_H5_LABEL_CATALOG } from "./labels";
import type { DingTalkH5AuthAdapter, EnsureDingTalkH5SessionOptions } from "./session";

export const inside: EnsureDingTalkH5SessionOptions = { isInDingTalk: () => true };
export const outside: EnsureDingTalkH5SessionOptions = { isInDingTalk: () => false };
export const ZH = DINGTALK_H5_LABEL_CATALOG["zh-CN"];

/** 宿主自己的 HTTP 错误(库不认识,只经 `messageOf` 映射)。 */
export class HostHttpError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function fakeAdapter(overrides: Partial<DingTalkH5AuthAdapter> = {}): DingTalkH5AuthAdapter {
  let token: string | null = null;
  return {
    loadConfig: vi.fn(async () => ({ corpId: "corp-1", clientId: null })),
    exchangeCode: vi.fn(async () => ({ token: "t-issued", expiresAt: null })),
    persistToken: vi.fn((next: string) => {
      token = next;
    }),
    currentToken: vi.fn(() => token),
    clearToken: vi.fn(() => {
      token = null;
    }),
    ...overrides,
  };
}

export function queryTestId(host: ParentNode | undefined, testId: string): Element | null {
  return host?.querySelector(`[data-test-id='${testId}']`) ?? null;
}
