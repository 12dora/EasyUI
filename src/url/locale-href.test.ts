import { describe, expect, it } from "vitest";

import { createLocaleHref, localeHref, stripLocale, switchLocaleHref } from "./locale-href";

const LOCALES = ["zh-CN", "en"] as const;

describe("localeHref", () => {
  it("prefixes site-absolute paths, keeping query and hash", () => {
    expect(localeHref("zh-CN", "/app/x?y=1#z")).toBe("/zh-CN/app/x?y=1#z");
    expect(localeHref("zh-CN", "/app/")).toBe("/zh-CN/app/");
  });
  it("turns the root into the bare locale root", () => {
    expect(localeHref("zh-CN", "/")).toBe("/zh-CN");
    expect(localeHref("zh-CN", "/?a=1")).toBe("/zh-CN?a=1");
  });
  it("leaves already-prefixed paths unchanged", () => {
    expect(localeHref("zh-CN", "/zh-CN")).toBe("/zh-CN");
    expect(localeHref("zh-CN", "/zh-CN/")).toBe("/zh-CN/");
    expect(localeHref("zh-CN", "/zh-CN/app?x=1")).toBe("/zh-CN/app?x=1");
    expect(localeHref("zh-CN", "/zh-CN?x=1")).toBe("/zh-CN?x=1");
  });
  it("does not mistake a longer first segment for the locale", () => {
    expect(localeHref("en", "/entries")).toBe("/en/entries");
    expect(localeHref("zh-CN", "/zh-CNx/app")).toBe("/zh-CN/zh-CNx/app");
  });
  it("matches segments case-sensitively", () => {
    expect(localeHref("zh-CN", "/ZH-cn/app")).toBe("/zh-CN/ZH-cn/app");
    expect(localeHref("zh-CN", "/ZH-cn/app", { locales: LOCALES })).toBe("/zh-CN/ZH-cn/app");
  });
  it("replaces another known locale only when locales are given", () => {
    expect(localeHref("zh-CN", "/en/app?x=1#h", { locales: LOCALES })).toBe("/zh-CN/app?x=1#h");
    expect(localeHref("zh-CN", "/en", { locales: LOCALES })).toBe("/zh-CN");
    expect(localeHref("zh-CN", "/en/", { locales: LOCALES })).toBe("/zh-CN/");
    expect(localeHref("zh-CN", "/en?x=1", { locales: LOCALES })).toBe("/zh-CN?x=1");
    expect(localeHref("zh-CN", "/en/app")).toBe("/zh-CN/en/app");
  });
  it("leaves external, hash, query and relative paths alone", () => {
    for (const path of [
      "https://example.com/app",
      "http://example.com",
      "mailto:a@example.com",
      "tel:123",
      "//cdn.example.com/x",
      "#top",
      "?q=1",
      "app/x",
      "./x",
      "../x",
      "",
    ]) {
      expect(localeHref("zh-CN", path, { locales: LOCALES })).toBe(path);
    }
  });
  it("ignores an empty locale", () => {
    expect(localeHref("", "/app")).toBe("/app");
  });
});

describe("stripLocale", () => {
  it("splits a known locale off the path", () => {
    expect(stripLocale("/en/app", LOCALES)).toEqual({ locale: "en", path: "/app" });
    expect(stripLocale("/zh-CN/app/x", LOCALES)).toEqual({ locale: "zh-CN", path: "/app/x" });
  });
  it("maps the bare locale (with or without trailing slash) to /", () => {
    expect(stripLocale("/en", LOCALES)).toEqual({ locale: "en", path: "/" });
    expect(stripLocale("/en/", LOCALES)).toEqual({ locale: "en", path: "/" });
  });
  it("returns the path untouched when no known locale leads it", () => {
    expect(stripLocale("/app/en", LOCALES)).toEqual({ locale: null, path: "/app/en" });
    expect(stripLocale("/EN/app", LOCALES)).toEqual({ locale: null, path: "/EN/app" });
    expect(stripLocale("/", LOCALES)).toEqual({ locale: null, path: "/" });
    expect(stripLocale("/entries", LOCALES)).toEqual({ locale: null, path: "/entries" });
  });
});

describe("switchLocaleHref", () => {
  it("swaps the locale and keeps path, query and hash", () => {
    expect(switchLocaleHref("/zh-CN/app/x?y=1#z", "en", LOCALES)).toBe("/en/app/x?y=1#z");
    expect(switchLocaleHref("/zh-CN", "en", LOCALES)).toBe("/en");
  });
  it("adds the prefix when the href has none, and is idempotent for the same locale", () => {
    expect(switchLocaleHref("/app", "en", LOCALES)).toBe("/en/app");
    expect(switchLocaleHref("/en/app", "en", LOCALES)).toBe("/en/app");
  });
  it("leaves external links alone", () => {
    expect(switchLocaleHref("https://example.com/en/x", "zh-CN", LOCALES)).toBe("https://example.com/en/x");
  });
});

describe("createLocaleHref", () => {
  it("binds the locale and options", () => {
    const href = createLocaleHref("zh-CN", { locales: LOCALES });
    expect(href("/app")).toBe("/zh-CN/app");
    expect(href("/en/app")).toBe("/zh-CN/app");
    expect(createLocaleHref("en")("/")).toBe("/en");
  });
});
