/**
 * 用户风险:antd 表头单元格 ::before 画一排短竖刻度,表身却没有竖线,列边界对不齐。
 * 唯一机制是 antd Table token `headerSplitColor: "transparent"`(EASY_ANTD_COMPONENTS);table.css 不再另打 ::before 补丁。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { EASY_ANTD_COMPONENTS } from "../antd/theme";

const css = readFileSync(join(__dirname, "table.css"), "utf8");

describe("表头列分隔", () => {
  it("由 antd token 关掉,不靠 CSS 覆盖 th::before", () => {
    expect(EASY_ANTD_COMPONENTS.Table.headerSplitColor).toBe("transparent");
    expect(css).not.toMatch(/th[^{]*::before\s*\{[^}]*background-color:\s*transparent/);
  });
});
