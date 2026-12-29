// @vitest-environment node
// easyui-check-test-lint 的边界回归:预处理误判、作用域、豁免注释、假定时器、泛型、CLI 路径。
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { callArgs } from "./test-lint-code.mjs";
import { classify } from "./test-lint-files.mjs";
import { importsPlaywright, lintSource } from "./test-lint-rules.mjs";
import { main } from "./test-lint.mjs";

const EXPORTS = new Set([".", "./shell", "./testing"]);
const rules = (text, kind = "test") => lintSource(text, { kind, exports: EXPORTS }).map((finding) => `${finding.line}:${finding.rule}`);
const lines = (...parts) => parts.join("\n");

describe("#1 JSX self-closing tags and unterminated regex", () => {
  it("`} />` does not swallow the rest of the line", () => {
    expect(rules("root.render(<App prop={1} />); setTimeout(r, 300);")).toEqual(["1:real-wait"]);
    expect(rules("const el = <App prop={1} />; const r = createRoot(host);")).toEqual(["1:local-shell"]);
    expect(rules("setTimeout(r, 300); const x = <A b={1} />; // test-lint-allow: 真实动画回调")).toEqual([]);
  });

  it("a `/` without a closing `/` on the line is not a regex", () => {
    // 非法片段:`(` 之后的 `/` 看起来能开始正则,但本行没有闭合 `/`。
    expect(rules("foo(/ 2); setTimeout(r, 300);")).toEqual(["1:real-wait"]);
  });
});

describe("#2 Playwright exclusion looks at real imports only", () => {
  it("a fixture string mentioning @playwright/test keeps the file in scope", () => {
    expect(classify("a.test.ts", "const fixture = 'import { test } from \"@playwright/test\"';\nsetTimeout(r, 300);")).toBe("test");
    expect(classify("a.test.ts", '// from "@playwright/test"\n')).toBe("test");
    expect(classify("tests/helper.ts", 'import { test } from "@playwright/test";\n')).toBeNull();
  });
});

describe("#3 identifier delays: helper parameter first, then the nearest visible const", () => {
  it("a same-named const elsewhere neither silences nor triggers a helper", () => {
    const helper = "const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));";
    expect(rules(lines(helper, 'it("a", () => { const ms = 0; expect(ms).toBe(0); });', 'it("b", async () => { await wait(500); });'), "helper")).toEqual(["3:real-wait"]);
    expect(rules(lines(helper, 'it("a", () => { const ms = 200; expect(ms).toBe(200); });', 'it("b", async () => { await wait(0); });'), "helper")).toEqual([]);
  });

  it("per-test consts resolve to the nearest preceding declaration", () => {
    const text = lines('it("a", () => {', "  const DELAY = 0;", "  setTimeout(r, DELAY);", "});", 'it("b", () => {', "  const DELAY = 300;", "  setTimeout(r, DELAY);", "});");
    expect(rules(text)).toEqual(["7:real-wait"]);
    const swapped = text.replace("DELAY = 0", "DELAY = X").replace("DELAY = 300", "DELAY = 0").replace("DELAY = X", "DELAY = 300");
    expect(rules(swapped)).toEqual(["3:real-wait"]);
  });
});

describe("#4 template specifiers with interpolation", () => {
  it("flags the static prefix when it already reaches node_modules or src", () => {
    expect(rules("await import(`../node_modules/@easy-enterprise/ui/src/${name}`);")).toEqual(["1:deep-import"]);
    expect(rules("await import(`@easy-enterprise/ui/src/${name}`);")).toEqual(["1:deep-import"]);
    expect(rules("vi.mock(`@easy-enterprise/ui/src/${name}`, () => ({}));")).toEqual(["1:deep-import"]);
    expect(rules("await import(`@easy-enterprise/ui/${entry}`);")).toEqual([]);
  });
});

describe("#5 test-lint-allow parsing", () => {
  it("only a comment that starts with the marker counts", () => {
    expect(rules("// 不要用 test-lint-allow,请改用 fake timers\nconst a = 1;")).toEqual([]);
    expect(rules("// removed old test-lint-allow: was flaky\nsetTimeout(r, 300);")).toEqual(["2:real-wait"]);
  });

  it("a JSX comment on its own line covers the next line", () => {
    expect(rules("{/* test-lint-allow: 第三方组件只认墙钟 */}\n<Comp onClick={() => setTimeout(r, 300)} />")).toEqual([]);
  });

  it("a leading block comment followed by code covers only its own line", () => {
    expect(rules("/* test-lint-allow: 真实回调 */ setTimeout(r, 100);\nsetTimeout(r, 300);")).toEqual(["2:real-wait"]);
  });

  it("decorative stars in a multi-line block are not a reason", () => {
    expect(rules("/*\n * test-lint-allow:\n *\n */\nsetTimeout(r, 300);")).toEqual(["1:allow-without-reason"]);
    expect(rules("/*\n * test-lint-allow real-wait:\n *   第三方库只认墙钟\n */\nsetTimeout(r, 300);")).toEqual([]);
  });
});

describe("#6 fake timers must fake setTimeout to exempt the file", () => {
  it("toFake without setTimeout does not exempt; default and explicit setTimeout do", () => {
    expect(rules('vi.useFakeTimers({ toFake: ["Date"] });\nsetTimeout(r, 10);')).toEqual(["2:real-wait"]);
    expect(rules('vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });\nsetTimeout(r, 10);')).toEqual([]);
    expect(rules("vi.useFakeTimers({ now: 0 });\nsetTimeout(r, 10);")).toEqual([]);
  });
});

describe("#7 argument splitting and helper detection", () => {
  it("a parenthesis-less arrow helper is judged at its calls", () => {
    expect(rules("const wait = ms => new Promise(r => setTimeout(r, ms));\nawait wait(0);", "helper")).toEqual([]);
    expect(rules("const wait = ms => new Promise(r => setTimeout(r, ms));\nawait wait(50);", "helper")).toEqual(["2:real-wait"]);
  });

  it("generic type arguments do not split arguments", () => {
    expect(rules("setTimeout(() => make<string, number>(), 0);")).toEqual([]);
    expect(callArgs("f(a<b, c>d)", 1).args).toHaveLength(2);
    const helper = "function wait(opts: Record<string, number>, ms: number) { return new Promise((r) => setTimeout(r, ms)); }";
    expect(rules(`${helper}\nawait wait({}, 300);`, "helper")).toEqual(["2:real-wait"]);
  });

  it("the helper must actually contain the setTimeout", () => {
    const text = lines("function format(ms: number) { return String(ms); }", 'it("t", async () => {', "  let ms = 300;", "  await new Promise((r) => setTimeout(r, ms));", '  expect(format(0)).toBe("0");', "});");
    expect(rules(text)).toEqual(["4:real-wait"]);
  });

  it("global.setTimeout counts; an explicit undefined uses the default delay", () => {
    expect(rules("global.setTimeout(r, 300);")).toEqual(["1:real-wait"]);
    expect(rules("function sleep(ms = 20) { return new Promise((r) => setTimeout(r, ms)); }\nawait sleep(undefined);", "helper")).toEqual(["2:real-wait"]);
  });
});

describe("#8 generics with object types before a specifier", () => {
  it("vi.importActual<{ a: string; b: number }> still yields the specifier", () => {
    expect(rules('await vi.importActual<{ a: string; b: number }>("@easy-enterprise/ui/internal");')).toEqual(["1:deep-import"]);
  });
});

describe("#9 local-shell needs a shell-like body", () => {
  it("same-named business helpers and deferred resolvers are not flagged", () => {
    expect(rules('const tick = () => click("contract-backfill");\nlet settle = () => {};')).toEqual([]);
    expect(rules("const settle = () =>\n  wait(0)\n    .then(() => wait(0));")).toEqual(["1:local-shell"]);
    expect(rules("const tick = () => act(() => vi.advanceTimersByTime(10));\nfunction flush() {\n  return Promise.resolve();\n}")).toEqual(["1:local-shell", "2:local-shell"]);
  });
});

describe("#10 CLI paths", () => {
  const root = mkdtempSync(path.join(tmpdir(), "test-lint-edge-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "apps/demo/src"), { recursive: true });
  writeFileSync(path.join(root, "apps/demo/package.json"), "{}");
  writeFileSync(path.join(root, "apps/demo/src/a.test.ts"), "it('a', () => {});\n");
  writeFileSync(path.join(root, "apps/demo/src/b.test.ts"), "setTimeout(r, 300);\n");
  writeFileSync(path.join(root, "list.txt"), "src/b.test.ts\n");
  symlinkSync(path.join(root, "apps/demo"), path.join(root, "apps/link"));
  const run = (argv) => main(argv, { cwd: root, exports: EXPORTS, write: () => undefined });

  it("repeated --changed accumulates", () => {
    expect(run(["--cwd", "apps/demo", "--changed", "src/b.test.ts", "--changed", "src/a.test.ts"])).toBe(1);
  });

  it("a symlinked --cwd still matches real --changed paths", () => {
    expect(run(["--cwd", "apps/link", "--changed", "apps/demo/src/b.test.ts"])).toBe(1);
  });

  it("--files-from falls back to the app directory for the list file", () => {
    writeFileSync(path.join(root, "apps/demo/inner.txt"), "src/b.test.ts\n");
    expect(run(["--cwd", "apps/demo", "--files-from", "inner.txt"])).toBe(1);
    expect(run(["--cwd", "apps/demo", "--files-from", "list.txt"])).toBe(1);
  });
});

describe("#11 masking corner cases", () => {
  it("unterminated apostrophes, postfix ++ division, and regex after if (…)", () => {
    expect(rules("render(<p>It's loading</p>); setTimeout(r, 300);")).toEqual(["1:real-wait"]);
    expect(rules("const x = a++ / 2; setTimeout(r, 300);")).toEqual(["1:real-wait"]);
    expect(rules("if (ok) /setTimeout\\(r, 9\\)/.test(s);")).toEqual([]);
  });

  it("unary plus and multi-declarations evaluate", () => {
    expect(rules("setTimeout(r, +0);")).toEqual([]);
    expect(rules("const DELAY = 0, OTHER = 1;\nsetTimeout(r, DELAY);")).toEqual([]);
  });
});

describe("#12 a mock call's generic never spans statements", () => {
  it("a later generic call or arrow is not a specifier", () => {
    const head = 'const m = await vi.importActual<Foo>("./ok");';
    expect(rules(`${head}\nconst y = make<Bar>("@easy-enterprise/ui/src/foo");`)).toEqual([]);
    expect(rules(`${head}\nconst get = () => ("@easy-enterprise/ui/src/foo");`)).toEqual([]);
    expect(importsPlaywright(`${head}\nconst y = make<Bar>("@playwright/test");`)).toBe(false);
    expect(rules('vi.importActual<\n  typeof import("./x")\n>("@easy-enterprise/ui/src/foo");')).toEqual(["3:deep-import"]);
  });
});

describe("#13 fake-timer options are read without comments", () => {
  it("a comment mentioning setTimeout does not exempt the file", () => {
    const text = lines("vi.useFakeTimers({", "  // keep setTimeout real, only fake Date", '  toFake: ["Date"],', "});", "setTimeout(r, 300);");
    expect(rules(text)).toEqual(["5:real-wait"]);
    expect(rules('vi.useFakeTimers({ toFake: [`setTimeout`] });\nsetTimeout(r, 10);')).toEqual([]);
  });
});

describe("#14 inline object types and annotated return types", () => {
  it("object types in generics and parameters do not end the scan", () => {
    expect(rules("setTimeout(() => make<{ a: string; b: number }, string>(), 0);")).toEqual([]);
    const helper = "function wait(opts: { a: number; b: number }, ms: number) { return new Promise((r) => setTimeout(r, ms)); }";
    expect(rules(`${helper}\nawait wait({ a: 1, b: 2 }, 0);`, "helper")).toEqual([]);
    expect(rules("const flush = async (opts: { a: number; b: number }) => { await Promise.resolve(); };")).toEqual(["1:local-shell"]);
  });

  it("object and function return types are skipped to reach the body", () => {
    const objectReturn = "function wait(ms: number): { p: Promise<void> } { return { p: new Promise((r) => setTimeout(r, ms)) }; }";
    expect(rules(`${objectReturn}\nawait wait(0);\nawait wait(5);`, "helper")).toEqual(["3:real-wait"]);
    const arrow = lines("const wait = (ms: number): Promise<{ a: number; b: string }> => {", '  return new Promise((r) => setTimeout(() => r({ a: 1, b: "x" }), ms));', "};");
    expect(rules(`${arrow}\nawait wait(0);\nawait wait(20);`, "helper")).toEqual(["5:real-wait"]);
    // 返回类型里的 Promise 不算函数体:tick 不报,flush 的体里真有 await 才报。
    expect(rules("const tick = (): (() => Promise<void>) => () => {};\nconst flush = (): (() => Promise<void>) => async () => { await x; };")).toEqual(["2:local-shell"]);
  });
});

describe("#15 const resolution follows block scope", () => {
  it("a sibling block's const or a nearer let / parameter does not silence a wait", () => {
    const sibling = lines('it("a", () => {', "  const ms = 0;", "});", 'it("b", () => {', "  let ms = 500;", "  setTimeout(r, ms);", "});");
    expect(rules(sibling)).toEqual(["6:real-wait"]);
    expect(rules(lines("const ms = 0;", 'it("b", () => {', "  let ms = 500;", "  setTimeout(r, ms);", "});"))).toEqual(["4:real-wait"]);
    expect(rules("const ms = 0;\n[1].forEach((ms) => setTimeout(r, ms));")).toEqual(["2:real-wait"]);
    expect(rules(lines("const ms = 0;", 'it("b", () => {', "  expect(ms).toBe(0);", "  setTimeout(r, ms);", "});"))).toEqual([]);
  });
});

describe("#16 the allow marker needs a boundary", () => {
  it("test-lint-allowed / test-lint-allow-list are ordinary comments", () => {
    expect(rules("// test-lint-allowed\nsetTimeout(r, 300);")).toEqual(["2:real-wait"]);
    expect(rules("// test-lint-allow-list\nsetTimeout(r, 300);")).toEqual(["2:real-wait"]);
    expect(rules("// test-lint-allow\nsetTimeout(r, 300);")).toEqual(["1:allow-without-reason"]);
  });
});
