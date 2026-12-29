import { describe, expect, it } from "vitest";

import { rowsToCsv as rowsToCsvRaw, type CsvColumn } from "./csv";

/** 断言正文时不带 BOM;缺省带 BOM 另有用例。 */
const rowsToCsv: typeof rowsToCsvRaw = (rows, columns, options = {}) => rowsToCsvRaw(rows, columns, { bom: false, ...options });

interface Row {
  name: string;
  amount: number | string | null;
  note?: string;
}

const columns: CsvColumn<Row>[] = [
  { header: "Name", value: "name" },
  { header: "Amount", value: "amount", numeric: true },
];

describe("rowsToCsv · RFC 4180", () => {
  it("joins records with CRLF, no trailing newline, header first", () => {
    expect(rowsToCsv([{ name: "a", amount: 1 }, { name: "b", amount: 2 }], columns)).toBe("Name,Amount\r\na,1\r\nb,2");
  });

  it("quotes fields with commas, quotes and line breaks, doubling inner quotes", () => {
    const csv = rowsToCsv([{ name: 'He said "hi", ok', amount: 1 }, { name: "line1\nline2", amount: 2 }, { name: "cr\rcr", amount: 3 }], columns);
    expect(csv).toBe('Name,Amount\r\n"He said ""hi"", ok",1\r\n"line1\nline2",2\r\n"cr\rcr",3');
  });

  it("writes empty fields for null / undefined / NaN and ISO strings for dates", () => {
    const cols: CsvColumn<Record<string, unknown>>[] = [
      { header: "a", value: "a" },
      { header: "b", value: "b" },
      { header: "c", value: "c" },
      { header: "d", value: "d" },
      { header: "e", value: "e" },
    ];
    expect(rowsToCsv([{ a: null, b: undefined, c: Number.NaN, d: new Date("2026-03-01T04:00:00.000Z"), e: true }], cols, { header: false })).toBe(
      ",,,2026-03-01T04:00:00.000Z,true",
    );
  });

  it("supports accessor functions, header:false, a custom delimiter and the BOM", () => {
    const cols: CsvColumn<Row>[] = [{ header: "n", value: (row) => row.name.toUpperCase() }, { header: "v", value: "amount" }];
    expect(rowsToCsv([{ name: "a;b", amount: 1 }], cols, { delimiter: ";", header: false, bom: true })).toBe('﻿"A;B";1');
    expect(rowsToCsv([], columns, { bom: true })).toBe("﻿Name,Amount");
  });

  it("rejects an invalid delimiter", () => {
    expect(() => rowsToCsv([], columns, { delimiter: "ab" })).toThrow(RangeError);
    expect(() => rowsToCsv([], columns, { delimiter: '"' })).toThrow(RangeError);
  });
});

describe("rowsToCsv · formula injection", () => {
  it.each(["=SUM(A1)", "+1+1", "-cmd|' /C calc'!A0", "@SUM(1)", "\tcmd", "\rcmd"])("prefixes a quote for text starting with %j", (text) => {
    const csv = rowsToCsv([{ name: text, amount: 0 }], columns, { header: false });
    expect(csv.startsWith(`"'${text}"`) || csv.startsWith(`'${text}`)).toBe(true);
  });

  it("protects header cells too", () => {
    expect(rowsToCsv([], [{ header: "=HYPERLINK(1)", value: "name" }])).toBe("'=HYPERLINK(1)");
  });

  it("leaves harmless text and mid-string symbols alone", () => {
    expect(rowsToCsv([{ name: "a=b+c-d@e", amount: 1 }], columns, { header: false })).toBe("a=b+c-d@e,1");
  });

  it("keeps typed negative numbers numeric, with or without a numeric declaration", () => {
    const cols: CsvColumn<Row>[] = [{ header: "n", value: "amount" }, { header: "m", value: "amount", numeric: true }];
    expect(rowsToCsv([{ name: "x", amount: -5.25 }], cols, { header: false })).toBe("-5.25,-5.25");
  });

  it("keeps numeric strings numeric only in numeric columns", () => {
    const cols: CsvColumn<Row>[] = [{ header: "plain", value: "amount" }, { header: "num", value: "amount", numeric: true }];
    expect(rowsToCsv([{ name: "x", amount: "-12.5" }, { name: "y", amount: "+3" }, { name: "z", amount: "-1e3" }], cols, { header: false })).toBe(
      "'-12.5,-12.5\r\n'+3,+3\r\n'-1e3,-1e3",
    );
  });

  it("still protects non-numeric text in a numeric column", () => {
    expect(rowsToCsv([{ name: "x", amount: "-2+3" }, { name: "y", amount: "=1+1" }], columns, { header: false })).toBe("x,'-2+3\r\ny,'=1+1");
  });

  it("quotes after prefixing when the neutralized text needs quoting", () => {
    expect(rowsToCsv([{ name: '=A1,"x"', amount: 0 }], columns, { header: false })).toBe('"\'=A1,""x""",0');
  });
});

describe("rowsToCsv 缺省 BOM", () => {
  it("缺省带 UTF-8 BOM,Excel 打开中文不乱码", () => {
    expect(rowsToCsvRaw([], [{ header: "名称", value: "name" }])).toBe("\uFEFF名称");
  });
});
