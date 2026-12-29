/**
 * 用户风险:胶囊的收起容器展开时改成 overflow:visible 后,网格项不再是滚动容器,自动最小宽度回到内容的 min-content ——
 * 超长条件胶囊(nowrap + truncate)不再省略,把筛选行撑出屏幕(手机 390px 横向溢出)。
 * happy-dom 不算布局,这里钉规则本身:不裁剪的展开态必须同时声明 min-width: 0。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "theme.css"), "utf8");
const rule = /\.easy-collapse-overflow-open\.easy-collapse-open\s*>\s*\.easy-collapse-inner\s*\{([^}]*)\}/.exec(css);

describe("theme.css .easy-collapse-overflow-open", () => {
  it("展开态不裁剪(overflow: visible)且网格项可收缩(min-width: 0)", () => {
    expect(rule).not.toBeNull();
    expect(rule?.[1]).toMatch(/overflow:\s*visible/);
    expect(rule?.[1]).toMatch(/min-width:\s*0/);
  });
});
