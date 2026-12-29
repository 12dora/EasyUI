import { describe, expect, it } from "vitest";

import { resolvePreference, type PendingPreference } from "./preference-pending";

const identity = { id: "snapshot" };
const context = { identity, accountId: "acc-1", locale: "zh-CN", generation: 0, stored: "compact" as const };

function pending(overrides: Partial<PendingPreference<"compact" | "comfortable">> = {}): PendingPreference<"compact" | "comfortable"> {
  return { identity, accountId: "acc-1", locale: "zh-CN", generation: 0, value: "comfortable", saving: true, ...overrides };
}

describe("resolvePreference", () => {
  it("没有乐观值:显示身份里的值", () => {
    expect(resolvePreference(null, context)).toEqual({ value: "compact", saving: false });
  });

  it("写回在途:显示乐观值并标记保存中", () => {
    expect(resolvePreference(pending(), context)).toEqual({ value: "comfortable", saving: true });
  });

  it("写回完成:维持到身份对象换掉为止", () => {
    expect(resolvePreference(pending({ saving: false }), context)).toEqual({ value: "comfortable", saving: false });
    expect(resolvePreference(pending({ saving: false }), { ...context, identity: { id: "refreshed" } })).toEqual({ value: "compact", saving: false });
  });

  it("换人、换语言、会话代数变化:乐观值作废", () => {
    expect(resolvePreference(pending(), { ...context, accountId: "acc-2" }).value).toBe("compact");
    expect(resolvePreference(pending(), { ...context, locale: "en" }).value).toBe("compact");
    expect(resolvePreference(pending(), { ...context, generation: 1 }).value).toBe("compact");
  });
});
