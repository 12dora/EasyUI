/**
 * 用户风险:侧栏把 href 原样当成路径比,带 `?query` / `#hash` 的入口点下去就永远
 * 匹配不上真实 pathname,标记会在导航落地前"跳回原处"。
 */
import { describe, expect, it } from "vitest";

import { intentPathOf, isAtLocation } from "./nav-intent";

describe("intentPathOf", () => {
  it("原样返回纯路径", () => {
    expect(intentPathOf("/orders")).toBe("/orders");
    expect(intentPathOf("/zh/orders/list")).toBe("/zh/orders/list");
  });

  it("剥掉 query 与 hash", () => {
    expect(intentPathOf("/orders?status=open")).toBe("/orders");
    expect(intentPathOf("/orders#top")).toBe("/orders");
    expect(intentPathOf("/orders?status=open#top")).toBe("/orders");
    expect(intentPathOf("/orders#top?status=open")).toBe("/orders");
  });

  it("不做 locale 改写、不补斜杠", () => {
    expect(intentPathOf("orders")).toBe("orders");
    expect(intentPathOf("/orders/")).toBe("/orders/");
    expect(intentPathOf("?status=open")).toBe("");
  });
});

describe("isAtLocation", () => {
  const current = "http://localhost/orders?status=open#x";

  it("路径与 query 相同(hash 不参与)即同一地址", () => {
    expect(isAtLocation("/orders?status=open", current)).toBe(true);
    expect(isAtLocation("/orders?status=open#top", current)).toBe(true);
    expect(isAtLocation("http://localhost/orders?status=open", current)).toBe(true);
  });

  it("末尾斜杠与百分号编码不影响比较", () => {
    expect(isAtLocation("/orders/?status=open", current)).toBe(true);
    expect(isAtLocation("/客户", "http://localhost/%E5%AE%A2%E6%88%B7")).toBe(true);
    expect(isAtLocation("/", "http://localhost/")).toBe(true);
  });

  it("路径或 query 不同,以及无法解析的当前地址,都算不同", () => {
    expect(isAtLocation("/library?status=open", current)).toBe(false);
    expect(isAtLocation("/orders", current)).toBe(false);
    expect(isAtLocation("/orders", "about:blank")).toBe(false);
  });
});
