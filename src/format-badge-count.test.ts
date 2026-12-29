import { describe, expect, it } from "vitest";

import { BADGE_COUNT_MAX, formatBadgeCount } from "./format";

describe("formatBadgeCount", () => {
  it("缺省 99 封顶;上限可改;Infinity 不封顶", () => {
    expect(BADGE_COUNT_MAX).toBe(99);
    expect(formatBadgeCount(7)).toBe("7");
    expect(formatBadgeCount(99)).toBe("99");
    expect(formatBadgeCount(100)).toBe("99+");
    expect(formatBadgeCount(12, 9)).toBe("9+");
    expect(formatBadgeCount(12, 9.7)).toBe("9+");
    expect(formatBadgeCount(1, 0)).toBe("1");
    expect(formatBadgeCount(2, 0)).toBe("1+");
    expect(formatBadgeCount(12345, Number.POSITIVE_INFINITY)).toBe("12345");
  });

  it("0 / 负数 / 非有限数为空串(不画角标);小数取整", () => {
    expect(formatBadgeCount(0)).toBe("");
    expect(formatBadgeCount(-3)).toBe("");
    expect(formatBadgeCount(Number.NaN)).toBe("");
    expect(formatBadgeCount(Number.POSITIVE_INFINITY)).toBe("");
    expect(formatBadgeCount(0.4)).toBe("");
    expect(formatBadgeCount(3.9)).toBe("3");
  });
});
