// @vitest-environment happy-dom
/**
 * 用户风险:宿主按文档内联写判定函数,每次渲染身份门都给出新对象,下游按引用比较的 memo / effect 跟着空转。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../behavior-test-utils";
import type { EnterpriseShellGateInput, EnterpriseShellGateResult } from "./shell-gate";
import type { EnterpriseShellSessionIdentity } from "./types";
import { useShellGate } from "./use-shell-gate";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  canWork: boolean;
}

const IDENTITY: TestIdentity = {
  accountId: "u1",
  mustChangePassword: false,
  permissionRequestUrl: "https://example.com/apply",
  tableDensity: "compact",
  rowSpacing: "compact",
  canWork: true,
};

const STATE: EnterpriseShellGateInput<TestIdentity> = { identity: IDENTITY, permissionUrlPending: false, unavailable: null };

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe({ state, onResult }: { state: EnterpriseShellGateInput<TestIdentity>; onResult: (gate: EnterpriseShellGateResult<TestIdentity>) => void }) {
  // 故意内联:每次渲染都是新的函数与新的 gates 对象。
  onResult(useShellGate(state, { hasBusinessAccess: (identity) => identity.canWork, isAppAccessBlocked: () => false, gates: { onboarding: true } }));
  return null;
}

describe("useShellGate", () => {
  it("内联判定函数换了引用:会话状态不变时返回同一个结果对象", async () => {
    const results: EnterpriseShellGateResult<TestIdentity>[] = [];
    view = await mount(<Probe state={STATE} onResult={(gate) => results.push(gate)} />);
    await view.rerender(<Probe state={{ ...STATE }} onResult={(gate) => results.push(gate)} />);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ kind: "ready" });
    expect(results[1]).toBe(results[0]);
  });

  it("会话状态变了照常重算,并用最新的判定函数", async () => {
    const results: EnterpriseShellGateResult<TestIdentity>[] = [];
    view = await mount(<Probe state={STATE} onResult={(gate) => results.push(gate)} />);
    await view.rerender(<Probe state={{ ...STATE, identity: { ...IDENTITY, canWork: false } }} onResult={(gate) => results.push(gate)} />);
    expect(results[1]).toMatchObject({ kind: "onboarding" });
  });
});
