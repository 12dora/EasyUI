/**
 * `type-scale` 转换用例:任意像素字号 / 间距在像素值与 token / 阶梯完全相等时改写,
 * 行高相等的配对类一并去掉;不相等的标 [跳过] 并给出最接近的 token;只动静态类名;幂等。末尾是 CLI 往返。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { findTransform, transformText } from "./codemod-core.mjs";
import { TYPE_TOKENS, rewriteClassText } from "./codemod-type-scale-rules.mjs";

const CLI = fileURLToPath(new URL("./codemod.mjs", import.meta.url));

function run(text) {
  const outcome = transformText({ ts, transform: findTransform("type-scale"), file: "sample.tsx", text });
  return outcome ?? { before: text, after: text, edits: 0, notes: [] };
}

const jsx = (classes) => `export const A = () => <div className="${classes}" />;\n`;
const rewritten = (classes) => run(jsx(classes)).after.match(/className="([^"]*)"/)[1];
const skips = (outcome) => outcome.notes.filter((note) => note.kind === "skip").map((note) => note.message);

describe("type-scale · 字号", () => {
  it("字号档与 src/theme.css 一致", () => {
    const css = readFileSync(fileURLToPath(new URL("../src/theme.css", import.meta.url)), "utf8");
    for (const { name, px, lh } of TYPE_TOKENS) {
      const key = name.replace("text-", "");
      expect(css, name).toContain(`--text-size-${key}: ${px}px;`);
      expect(css, name).toContain(`--text-size-${key}-lh: ${lh}px;`);
    }
  });

  it("像素值与 token 完全相等才改:14 → body、12 → caption、16 → section-title、22 → page-title、26 → stat、15 → prose", () => {
    expect(rewritten("text-[14px]")).toBe("text-body");
    expect(rewritten("text-[12px]")).toBe("text-caption");
    expect(rewritten("text-[16px]")).toBe("text-section-title");
    expect(rewritten("text-[22px]")).toBe("text-page-title");
    expect(rewritten("text-[26px]")).toBe("text-stat");
    expect(rewritten("text-[15px] font-medium")).toBe("text-prose font-medium");
  });

  it("行高相等的 leading-N / leading-[Npx] / text-[Npx]/N 一并去掉;不相等的 leading 保留", () => {
    expect(rewritten("text-[14px] leading-[22px] mt-[16px]")).toBe("text-body mt-4");
    expect(rewritten("leading-[22px] text-[14px]")).toBe("text-body");
    expect(rewritten("text-[12px] leading-[18px] text-muted")).toBe("text-caption text-muted");
    expect(rewritten("text-[15px] leading-7")).toBe("text-prose");
    expect(rewritten("text-[14px] leading-6")).toBe("text-body leading-6");
    expect(rewritten("text-[14px] leading-none")).toBe("text-body leading-none");
    expect(rewritten("text-[14px]/[22px]")).toBe("text-body");
  });

  it("变体与 important 前后缀保留;只有同变体的 leading 才配对", () => {
    expect(rewritten("md:text-[12px] md:leading-[18px]")).toBe("md:text-caption");
    expect(rewritten("hover:!text-[14px] mt-[4px]")).toBe("hover:!text-body mt-1");
    expect(rewritten("text-[14px]!")).toBe("text-body!");
    expect(rewritten("md:text-[14px] leading-[22px]")).toBe("md:text-body leading-[22px]");
  });

  it("16/24 的同尺寸档(card-title / body-plus)不猜语义,只改成 section-title;13px 不在档内(字段标签 text-label 带字重,不自动套)", () => {
    expect(rewritten("text-[16px] leading-6")).toBe("text-section-title");
    expect(rewritten("text-[16px]")).toBe("text-section-title");
    const bare = run(jsx("text-[13px]"));
    expect(bare.edits).toBe(0);
    expect(skips(bare)[0]).toContain("text-body(14/22)");
    expect(skips(bare)[0]).toContain("text-caption(12/18)");
    expect(TYPE_TOKENS.map((token) => token.name)).not.toContain("text-label");
  });

  it("非精确值不改并给出最接近的 token;text-[14px]/6 这类行高不一致也不改", () => {
    const near = run(jsx("text-[11px] text-[18px]"));
    expect(near.edits).toBe(0);
    expect(skips(near)[0]).toContain("最接近 text-caption(12/18)");
    expect(skips(near)[1]).toContain("最接近 text-section-title(16/24)");
    expect(skips(run(jsx("text-[13.6px]")))[0]).toContain("text-body(14/22)");
    const slash = run(jsx("text-[14px]/6"));
    expect(slash.edits).toBe(0);
    expect(skips(slash)[0]).toContain("text-body(14/22)");
  });

  it("没有配对行高的字号:改写并提示一次「行高改由 token 给出」", () => {
    const outcome = run(jsx("text-[14px] mt-[8px]") + jsx("text-[12px]"));
    expect(outcome.edits).toBe(2);
    const infos = outcome.notes.filter((note) => note.kind === "info");
    expect(infos).toHaveLength(1);
    expect(infos[0].message).toContain("2 处字号");
    expect(run(jsx("text-[14px] leading-[22px]")).notes.filter((note) => note.kind === "info")).toHaveLength(0);
  });
});

describe("type-scale · 共享行高", () => {
  it("同一元素上还有别的字号类(任意变体):配对的 leading-* 保留,字号照改", () => {
    expect(rewritten("text-[14px] leading-[22px] md:text-[16px]")).toBe("text-body leading-[22px] md:text-section-title");
    expect(rewritten("text-[14px] leading-[22px] md:text-base")).toBe("text-body leading-[22px] md:text-base");
    expect(rewritten("md:text-[12px] md:leading-[18px] hover:!text-[14px]")).toBe("md:text-caption md:leading-[18px] hover:!text-body");
    expect(rewritten("text-[14px] leading-[22px] text-red-500")).toBe("text-body text-red-500");
  });

  it("跨片段:三元分支、cn() 的多个实参、数组都算同一个元素", () => {
    const source = [
      `const a = cn("text-[14px] leading-[22px]", big && "text-[16px]");`,
      `const b = <p className={ok ? "text-[14px] leading-[22px]" : "text-[12px] leading-[18px]"} />;`,
      `const c = <p className={cn("text-[14px] leading-[22px]", "mt-[8px]", x && "text-red-500")} />;`,
      `const d = <p className={[\`text-[14px] leading-[22px]\`, "md:text-lg"]} />;`,
      ``,
    ].join("\n");
    expect(run(source).after).toBe(
      [
        `const a = cn("text-body leading-[22px]", big && "text-section-title");`,
        `const b = <p className={ok ? "text-body leading-[22px]" : "text-caption leading-[18px]"} />;`,
        `const c = <p className={cn("text-body", "mt-2", x && "text-red-500")} />;`,
        `const d = <p className={[\`text-body leading-[22px]\`, "md:text-lg"]} />;`,
        ``,
      ].join("\n"),
    );
  });

  it("不同元素互不影响;模板字符串里紧贴 ${} 的字号类也算在内", () => {
    const source = jsx("text-[14px] leading-[22px]") + jsx("text-[12px] leading-[18px]");
    expect(run(source).after).toBe(jsx("text-body") + jsx("text-caption"));
    expect(run("const a = <p className={`text-[14px] leading-[22px] ${size}text-lg`} />;\n").after).toBe("const a = <p className={`text-body leading-[22px] ${size}text-lg`} />;\n");
  });
});

describe("type-scale · 间距", () => {
  it("4px 的整数倍 → n/4;margin / padding / gap / space / 定位", () => {
    expect(rewritten("mt-[16px] mb-[8px] mx-[4px] my-[0px]")).toBe("mt-4 mb-2 mx-1 my-0");
    expect(rewritten("p-[12px] px-[20px] pt-[24px] pb-[32px]")).toBe("p-3 px-5 pt-6 pb-8");
    expect(rewritten("gap-[12px] gap-x-[8px] space-y-[16px]")).toBe("gap-3 gap-x-2 space-y-4");
    expect(rewritten("top-[4px] inset-x-[8px] left-[16px]")).toBe("top-1 inset-x-2 left-4");
  });

  it("负值:-mt-[4px] 与 mt-[-4px] 都是 -mt-1;双负为正;不允许负值的 gap / padding 不动", () => {
    expect(rewritten("-mt-[4px] mt-[-8px] -top-[4px]")).toBe("-mt-1 -mt-2 -top-1");
    expect(rewritten("-mt-[-4px]")).toBe("mt-1");
    expect(rewritten("gap-[-4px] p-[-4px]")).toBe("gap-[-4px] p-[-4px]");
  });

  it("2px 的奇数倍是 Tailwind 4 的精确半档:mt-[2px] → mt-0.5、mt-[6px] → mt-1.5", () => {
    expect(rewritten("mt-[2px] px-[6px] ml-[10px] -top-[2px] gap-[14px]")).toBe("mt-0.5 px-1.5 ml-2.5 -top-0.5 gap-3.5");
  });

  it("不是 2px 整数倍的像素微调:不改、标 [跳过] 并给出最接近的阶梯", () => {
    const outcome = run(jsx("mt-[3px] top-[1px] px-[5px] ml-[9px] mb-[3.5px]"));
    expect(outcome.edits).toBe(0);
    const messages = skips(outcome);
    expect(messages).toHaveLength(5);
    expect(messages[0]).toContain("mt-0.5(2px)、mt-1(4px)");
    expect(messages[1]).toContain("top-0(0px)、top-0.5(2px)");
    expect(messages[2]).toContain("px-1(4px)、px-1.5(6px)");
    expect(messages[3]).toContain("ml-2(8px)、ml-2.5(10px)");
    expect(messages[4]).toContain("mb-1(4px)");
  });

  it("变体与 important 保留;非间距的任意值(宽高、rem、变量)不碰", () => {
    expect(rewritten("md:hover:!mt-[8px] sm:p-[16px]!")).toBe("md:hover:!mt-2 sm:p-4!");
    expect(rewritten("w-[16px] h-[16px] text-[1rem] mt-[1rem] p-[var(--x)] bg-[url(a:b)]")).toBe("w-[16px] h-[16px] text-[1rem] mt-[1rem] p-[var(--x)] bg-[url(a:b)]");
  });
});

describe("type-scale · 哪些写法会被改", () => {
  it("className / xxxClassName 的字符串、{字符串}、三元、逻辑表达式、数组、对象键", () => {
    const source = [
      `export const A = () => (`,
      `  <Panel`,
      `    className={ok ? "text-[14px] mt-[8px]" : 'text-[12px]'}`,
      `    bodyClassName={[ok && "p-[16px]", "gap-[12px]"]}`,
      `    titleClassName={{ "text-[16px]": big, [dyn]: x }}`,
      `    labelClassName={(a || "px-[8px]") as string}`,
      `  />`,
      `);`,
      ``,
    ].join("\n");
    const { after, edits } = run(source);
    expect(edits).toBe(6);
    expect(after).toBe(
      source
        .replace('"text-[14px] mt-[8px]" : \'text-[12px]\'', '"text-body mt-2" : \'text-caption\'')
        .replace('"p-[16px]", "gap-[12px]"', '"p-4", "gap-3"')
        .replace('"text-[16px]"', '"text-section-title"')
        .replace('"px-[8px]"', '"px-2"'),
    );
  });

  it("cn() / clsx() 的字面量实参(含 className 之外的变量),其它函数的实参不碰", () => {
    const source = [
      `const base = cn("text-[14px] leading-[22px]", active && "mt-[8px]", { "p-[4px]": dense });`,
      `const more = clsx(["gap-[12px]"]);`,
      `const other = compute("text-[14px]");`,
      `const plain = "text-[14px]";`,
      `export const A = () => <div title="mt-[8px]" data-x="text-[14px]" className={other} />;`,
      ``,
    ].join("\n");
    const { after, edits } = run(source);
    expect(edits).toBe(4);
    expect(after).toBe(
      source
        .replace('cn("text-[14px] leading-[22px]", active && "mt-[8px]", { "p-[4px]": dense })', 'cn("text-body", active && "mt-2", { "p-1": dense })')
        .replace('"gap-[12px]"', '"gap-3"'),
    );
  });

  it("模板字符串:静态段改写,紧贴 ${} 的半截 token 不碰;反引号里的转义不动", () => {
    const source = [
      "export const A = () => (",
      "  <>",
      "    <div className={`text-[14px] ${tone} mt-[8px] bg-${color} p-[16px]`} />",
      "    <div className={`${a}text-[14px] x-${b} text-[12px]`} />",
      "    <div className={`text-[14px]${c}`} />",
      "    <div className={`text-[14px] mt-[8px]`} />",
      "  </>",
      ");",
      "",
    ].join("\n");
    const { after } = run(source);
    expect(after).toBe(
      source
        .replace("`text-[14px] ${tone} mt-[8px] bg-${color} p-[16px]`", "`text-body ${tone} mt-2 bg-${color} p-4`")
        .replace("`${a}text-[14px] x-${b} text-[12px]`", "`${a}text-[14px] x-${b} text-caption`")
        .replace("`text-[14px] mt-[8px]`", "`text-body mt-2`"),
    );
  });

  it("多行字符串:保留换行与缩进;删掉首 / 中 / 尾的配对 leading 不留多余空白", () => {
    expect(rewriteClassText("flex text-[14px] leading-[22px] gap-[8px]").text).toBe("flex text-body gap-2");
    expect(rewriteClassText("\n  text-[12px]\n  leading-[18px]\n  mt-[4px]\n").text).toBe("\n  text-caption\n  mt-1\n");
    expect(rewriteClassText("leading-[22px] flex text-[14px]").text).toBe("flex text-body");
    expect(rewriteClassText("flex leading-[22px] text-[14px]").text).toBe("flex text-body");
  });

  it("幂等:改写后再跑没有改动;没有任意像素的文件直接略过", () => {
    const first = run(jsx("text-[14px] leading-[22px] mt-[16px] p-[3px]") + jsx("text-[13px]"));
    expect(first.after).toBe(jsx("text-body mt-4 p-[3px]") + jsx("text-[13px]"));
    expect(run(first.after).edits).toBe(0);
    expect(transformText({ ts, transform: findTransform("type-scale"), file: "a.tsx", text: jsx("text-body mt-4") })).toBeNull();
  });
});

// ---------- CLI 往返 ----------

const PAGE = `import { cn } from "@/lib/cn";

export function Page({ on }) {
  return (
    <section className="p-[16px] gap-[12px]">
      <h1 className={cn("text-[22px] leading-7", on && "mt-[8px]")}>标题</h1>
      <p className="text-[14px] leading-[22px]">正文</p>
      <small className="text-[11px] top-[3px]">说明</small>
      <em className="text-[13px] mt-[2px]">强调</em>
    </section>
  );
}
`;

const FIXED = PAGE.replace('"p-[16px] gap-[12px]"', '"p-4 gap-3"')
  .replace('cn("text-[22px] leading-7", on && "mt-[8px]")', 'cn("text-page-title", on && "mt-2")')
  .replace('"text-[14px] leading-[22px]"', '"text-body"')
  .replace('"text-[13px] mt-[2px]"', '"text-[13px] mt-0.5"');

function writeHost() {
  const frontend = path.join(mkdtempSync(path.join(tmpdir(), "easyui-type-scale-")), "frontend");
  const files = {
    "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n',
    "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@easy-enterprise/ui": "file:../../vendor/ui.tgz" } }),
    "apps/web/app/page.tsx": PAGE,
    "apps/web/node_modules/dep/page.tsx": PAGE,
    "vendor/page.tsx": PAGE,
  };
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(frontend, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { frontend, page: path.join(frontend, "apps/web/app/page.tsx") };
}

function cli(args, cwd) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("type-scale · CLI", () => {
  it("预览不写文件并列出 [跳过];--write 写入、node_modules / vendor 不被触碰;再跑没有改动", () => {
    const { frontend, page } = writeHost();
    const preview = cli(["type-scale"], frontend);
    expect(preview.code, preview.stderr).toBe(0);
    expect(preview.stdout).toContain("预览");
    expect(preview.stdout).toContain('+    <section className="p-4 gap-3">');
    expect(preview.stdout).toContain("[跳过] apps/web/app/page.tsx:8:");
    expect(preview.stdout).toContain("text-[11px]");
    expect(preview.stdout).toContain("top-1(4px)");
    expect(readFileSync(page, "utf8")).toBe(PAGE);

    const written = cli(["type-scale", "--write"], frontend);
    expect(written.code, written.stderr).toBe(0);
    expect(written.stdout).toContain("已写入");
    expect(readFileSync(page, "utf8")).toBe(FIXED);
    expect(readFileSync(path.join(frontend, "apps/web/node_modules/dep/page.tsx"), "utf8")).toBe(PAGE);
    expect(readFileSync(path.join(frontend, "vendor/page.tsx"), "utf8")).toBe(PAGE);

    const again = cli(["type-scale", "--write"], frontend);
    expect(again.code).toBe(0);
    expect(again.stdout).toContain("已改 0 个文件");
    expect(readFileSync(page, "utf8")).toBe(FIXED);
  });

  it("--json 带 files / diff / notes;--list 列出 type-scale", () => {
    const { frontend } = writeHost();
    const json = JSON.parse(cli(["type-scale", "--json"], frontend).stdout);
    expect(json.name).toBe("type-scale");
    expect(json.files).toHaveLength(1);
    expect(json.files[0].notes.some((note) => note.kind === "skip" && note.message.includes("text-[11px]"))).toBe(true);
    expect(json.summary.changed).toBe(1);
    expect(cli(["--list"], tmpdir()).stdout).toContain("type-scale");
  });
});
