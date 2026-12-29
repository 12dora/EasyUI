/** className 工具类拆解的边界:变体前缀、important、方括号里的冒号。 */
import { describe, expect, it } from "vitest";

import { baseUtility, splitClassTokens } from "./class-tokens.mjs";

describe("baseUtility", () => {
  it("去掉变体前缀与 important 标记", () => {
    expect(baseUtility("md:hover:!mt-[3px]")).toBe("mt-[3px]");
    expect(baseUtility("text-[13px]!")).toBe("text-[13px]");
    expect(baseUtility("rounded-lg")).toBe("rounded-lg");
  });

  it("方括号里的冒号不算变体分隔符", () => {
    expect(baseUtility("hover:bg-[url(https://example.com/a.png)]")).toBe("bg-[url(https://example.com/a.png)]");
    expect(baseUtility("[&:hover]:shadow-card")).toBe("shadow-card");
  });
});

describe("splitClassTokens", () => {
  it("按任意空白切开并丢掉空串", () => {
    expect(splitClassTokens(["  rounded  border\n", "bg-paper "])).toEqual(["rounded", "border", "bg-paper"]);
  });
});
