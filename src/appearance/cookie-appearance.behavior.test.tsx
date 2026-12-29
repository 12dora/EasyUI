// @vitest-environment happy-dom
/**
 * 用户风险:客户端渲染的根(Next global-error)里引导脚本不执行,页面掉回浅色缺省;
 * 宿主各自手写的三行在「跟随系统」「强调色缺省」上各有各的错。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { applyCookieAppearance, useCookieAppearance } from "./cookie-appearance";
import { APPEARANCE_COOKIE } from "./resolve";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let systemDark = false;

function root() {
  return document.documentElement;
}

function attrs() {
  return [root().getAttribute("data-theme"), root().getAttribute("data-accent"), root().getAttribute("data-color-scheme"), root().style.colorScheme];
}

beforeEach(() => {
  systemDark = false;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ get matches() { return systemDark && query.includes("dark"); }, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }),
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const name of ["data-theme", "data-accent", "data-color-scheme"]) root().removeAttribute(name);
  root().style.colorScheme = "";
  document.cookie = `${APPEARANCE_COOKIE}=; path=/; max-age=0`;
});

function Root() {
  useCookieAppearance();
  return null;
}

describe("applyCookieAppearance", () => {
  it("cookie → <html> 属性(主题、强调色、明暗)", () => {
    document.cookie = `${APPEARANCE_COOKIE}=jade.rouge.dark; path=/`;
    expect(applyCookieAppearance()).toBe(true);
    expect(attrs()).toEqual(["jade", "rouge", "dark", "dark"]);
  });

  it("默认预设与预设强调色不写属性;跟随系统按 matchMedia 解析", () => {
    document.cookie = `${APPEARANCE_COOKIE}=navy.-.system; path=/`;
    systemDark = true;
    expect(applyCookieAppearance()).toBe(true);
    expect(attrs()).toEqual([null, null, "dark", "dark"]);
  });

  it("没有 cookie 或 cookie 不合约:什么也不做,也不写 cookie", () => {
    expect(applyCookieAppearance()).toBe(false);
    document.cookie = `${APPEARANCE_COOKIE}=bogus; path=/`;
    expect(applyCookieAppearance()).toBe(false);
    expect(attrs()).toEqual([null, null, null, ""]);
    expect(document.cookie).toContain(`${APPEARANCE_COOKIE}=bogus`);
  });

  it("可指定别的根元素", () => {
    document.cookie = `${APPEARANCE_COOKIE}=cloud.-.light; path=/`;
    const frame = document.createElement("html");
    expect(applyCookieAppearance(frame)).toBe(true);
    expect([frame.getAttribute("data-theme"), frame.getAttribute("data-color-scheme")]).toEqual(["cloud", "light"]);
    expect(attrs()).toEqual([null, null, null, ""]);
  });
});

describe("useCookieAppearance", () => {
  it("挂载时把 cookie 外观写回 <html>(React 清掉属性之后的补救)", async () => {
    document.cookie = `${APPEARANCE_COOKIE}=orange.-.dark; path=/`;
    view = await mount(<Root />);
    expect(attrs()).toEqual(["orange", null, "dark", "dark"]);
  });
});
