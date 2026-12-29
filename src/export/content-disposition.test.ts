import { describe, expect, it } from "vitest";

import { decodeExtValue, parseContentDisposition } from "./content-disposition";

const name = (header: string | null | undefined) => parseContentDisposition(header)?.filename;

describe("parseContentDisposition", () => {
  it("空头、缺处置类型返回 null", () => {
    expect(parseContentDisposition(null)).toBeNull();
    expect(parseContentDisposition("")).toBeNull();
    expect(parseContentDisposition('filename="a.csv"')).toBeNull();
  });

  it("只有类型:类型小写,文件名 null", () => {
    expect(parseContentDisposition("INLINE")).toEqual({ type: "inline", filename: null });
    expect(parseContentDisposition("attachment;")).toEqual({ type: "attachment", filename: null });
  });

  it("filename* (RFC 8187) 优先于 filename,参数顺序不限", () => {
    expect(name("attachment; filename=\"report.csv\"; filename*=UTF-8''%E6%8A%A5%E8%A1%A8.csv")).toBe("报表.csv");
    expect(name("attachment; filename*=utf-8'zh-CN'%E2%82%AC%20rates.csv; filename=rates.csv")).toBe("€ rates.csv");
    expect(name("attachment; filename*=ISO-8859-1''caf%E9.txt")).toBe("café.txt");
  });

  it("filename* 编码坏了或字符集不认识时退回 filename", () => {
    expect(name("attachment; filename*=UTF-8''%E6%8A; filename=fallback.csv")).toBe("fallback.csv");
    expect(name("attachment; filename*=GBK''%B1%A8.csv; filename=fallback.csv")).toBe("fallback.csv");
    expect(name("attachment; filename*=no-quotes.csv")).toBeNull();
  });

  it("带引号的 filename:反斜杠转义、可含分号与空格", () => {
    expect(name('attachment; filename="a \\"quoted\\" name; v2.csv"')).toBe('a "quoted" name; v2.csv');
    expect(name("attachment;filename=plain.csv")).toBe("plain.csv");
    expect(name("attachment; filename = spaced.csv ; size=10")).toBe("spaced.csv");
  });

  it("Latin-1 读出的 UTF-8 原字节还原成中文;不是合法 UTF-8 原样保留", () => {
    const mojibake = String.fromCharCode(...new TextEncoder().encode("报表.csv"));
    expect(name(`attachment; filename="${mojibake}"`)).toBe("报表.csv");
    expect(name('attachment; filename="caf\u00e9.txt"')).toBe("caf\u00e9.txt");
  });

  it("只取最后一段路径,空文件名为 null", () => {
    expect(name('attachment; filename="../../etc/passwd"')).toBe("passwd");
    expect(name('attachment; filename="C:\\\\tmp\\\\a.csv"')).toBe("a.csv");
    expect(name('attachment; filename=""')).toBeNull();
  });
});

describe("decodeExtValue", () => {
  it("解码 charset'lang'value", () => {
    expect(decodeExtValue("UTF-8''a%20b")).toBe("a b");
    expect(decodeExtValue("plain")).toBeNull();
  });
});
