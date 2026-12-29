/**
 * `easyui-doctor --suggest` 的路由 Link 检测器用例(suggest-router-link-events):内存文件系统,正例与反例(误报防线)。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];
const ID = "suggest-router-link-events";

/** sources 的键相对 apps/web。 */
function suggest(sources, { version = "0.15.0" } = {}) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }) };
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: APPS });
}

function hits(checks) {
  return checks.filter((check) => check.id === ID && check.status === "warn");
}

const TYPES = 'import type { RouterLinkProps } from "@easy-enterprise/ui/router";';

describe("suggest-router-link-events", () => {
  it("丢事件的适配:只取 href / children 的 RouterLinkProps 函数报一条,点名丢掉的事件与修法", () => {
    const code = [
      'import NextLink from "next/link";',
      TYPES,
      "export function AppLink({ href, children }: RouterLinkProps) {",
      "  return <NextLink href={href}>{children}</NextLink>;",
      "}",
    ].join("\n");
    const found = hits(suggest({ "components/link.tsx": code }));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ file: "apps/web/components/link.tsx", line: 3 });
    expect(found[0]?.detail).toContain("onPointerEnter");
    expect(found[0]?.detail).toContain("onClick");
    expect(found[0]?.fix).toContain("easyui-suggest-ignore suggest-router-link-events");
    expect(found[0]?.replacement).toContain("...anchor");
  });

  it("剩余参数原样展开(NextEasyLink 的写法)、整个 props 交给别的组件、五个事件显式绑定都不报", () => {
    const rest = [
      'import NextLink from "next/link";',
      TYPES,
      "export function A({ testId, replace, scroll, prefetch, ...anchor }: RouterLinkProps) {",
      "  return <NextLink {...anchor} data-test-id={testId} />;",
      "}",
    ].join("\n");
    const whole = `${TYPES}\nexport const B = (props: RouterLinkProps) => <Inner {...props} />;`;
    const call = `${TYPES}\nexport const C = (props: RouterLinkProps) => renderLink(props);`;
    const explicit = [
      TYPES,
      "export function D({ href, children, onClick, onPointerEnter, onPointerLeave, onFocus, onBlur }: RouterLinkProps) {",
      "  return <a href={href} onClick={onClick} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave} onFocus={onFocus} onBlur={onBlur}>{children}</a>;",
      "}",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": rest, "b.tsx": whole, "c.tsx": call, "d.tsx": explicit }))).toEqual([]);
  });

  it("剩余参数解构了却没用、只取了部分事件、只读 props.href 的都报,丢掉的事件逐个点名", () => {
    const unused = `${TYPES}\nexport function A({ href, children, ...anchor }: RouterLinkProps) {\n  return <a href={href}>{children}</a>;\n}`;
    const partial = `${TYPES}\nexport function B({ href, onClick, onFocus }: RouterLinkProps) {\n  return <a href={href} onClick={onClick} onFocus={onFocus} />;\n}`;
    const member = `${TYPES}\nexport const C = (props: RouterLinkProps) => <a href={props.href} onClick={props.onClick} />;`;
    const found = hits(suggest({ "a.tsx": unused, "b.tsx": partial, "c.tsx": member }));
    expect(found.map((check) => check.file)).toEqual(["apps/web/a.tsx", "apps/web/b.tsx", "apps/web/c.tsx"]);
    expect(found[1]?.detail).toContain("onPointerEnter、onPointerLeave、onBlur");
    expect(found[1]?.detail).not.toContain("onFocus、");
    expect(found[2]?.detail).toContain("onFocus");
    expect(found[2]?.detail).not.toContain("onClick");
  });


  it("剩余参数展开时,显式解构出来却没绑回元素的事件仍报;绑回了不报", () => {
    const dropped = `${TYPES}\nexport function A({ testId, onClick, ...anchor }: RouterLinkProps) {\n  return <a {...anchor} data-test-id={testId} />;\n}`;
    const bound = `${TYPES}\nexport function B({ testId, onClick, ...anchor }: RouterLinkProps) {\n  return <a {...anchor} onClick={(event) => onClick?.(event)} data-test-id={testId} />;\n}`;
    const found = hits(suggest({ "a.tsx": dropped, "b.tsx": bound }));
    expect(found.map((check) => check.file)).toEqual(["apps/web/a.tsx"]);
    expect(found[0]?.detail).toContain("(onClick)");
  });

  it("只在 JSX 展开里交出剩余参数才算转发:读取 / 打印 / 赋值剩余参数不算", () => {
    const read = `${TYPES}\nexport function A({ href, ...anchor }: RouterLinkProps) {\n  const { onFocus } = anchor;\n  return <a href={href} onFocus={onFocus} />;\n}`;
    const log = `${TYPES}\nexport function B({ href, ...anchor }: RouterLinkProps) {\n  console.log(anchor);\n  return <a href={href} />;\n}`;
    const found = hits(suggest({ "a.tsx": read, "b.tsx": log }));
    expect(found.map((check) => check.file)).toEqual(["apps/web/a.tsx", "apps/web/b.tsx"]);
    expect(found[0]?.detail).toContain("onPointerEnter");
    expect(found[0]?.detail).not.toContain("onFocus、");
  });
});

describe("suggest-router-link-events: 识别范围与豁免", () => {
  it("路由对象里的 Link(内联函数或同文件函数)与名为 AppLink 的函数同样检查", () => {
    const inline = [
      "export function useAdapter() {",
      "  return { Link: ({ href, children }) => <a href={href}>{children}</a>, navigate, useLocation };",
      "}",
    ].join("\n");
    const named = [
      "function OwnLink({ href, children }) { return <a href={href}>{children}</a>; }",
      "export const router = { Link: OwnLink, navigate };",
    ].join("\n");
    const appLink = [
      'import NextLink from "next/link";',
      TYPES,
      "export function AppLink({ href, children }) { return <NextLink href={href}>{children}</NextLink>; }",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": inline, "b.tsx": named, "c.tsx": appLink }));
    expect(found.map((check) => [check.file, check.line])).toEqual([
      ["apps/web/a.tsx", 2],
      ["apps/web/b.tsx", 1],
      ["apps/web/c.tsx", 3],
    ]);
  });

  it("页面返回链接渲染器、没有 navigate / useLocation 的对象、库自己的类型以外的形参、测试文件都不报", () => {
    const back = [
      'import type { PageBackLinkProps } from "@easy-enterprise/ui/enterprise";',
      "export function Back({ href, className, children }: PageBackLinkProps) { return <a href={href} className={className}>{children}</a>; }",
    ].join("\n");
    const lone = "export const links = { Link: ({ href }) => <a href={href} /> };";
    const local = 'import type { RouterLinkProps } from "./types";\nexport const A = ({ href }: RouterLinkProps) => <a href={href} />;';
    const test = `${TYPES}\nexport const A = ({ href }: RouterLinkProps) => <a href={href} />;`;
    expect(hits(suggest({ "a.tsx": back, "b.tsx": lone, "c.tsx": local, "d.test.tsx": test }))).toEqual([]);
  });

  it("豁免注释(所在行或上一行)有效,可限定检测项 id", () => {
    const body = `${TYPES}\n// easyui-suggest-ignore suggest-router-link-events\nexport const A = ({ href }: RouterLinkProps) => <a href={href} />;`;
    const other = `${TYPES}\n// easyui-suggest-ignore suggest-antd-shell\nexport const B = ({ href }: RouterLinkProps) => <a href={href} />;`;
    expect(hits(suggest({ "a.tsx": body })).length).toBe(0);
    expect(hits(suggest({ "b.tsx": other })).length).toBe(1);
  });

  it("库版本低于 0.15 时跳过并给一条 skip", () => {
    const code = `${TYPES}\nexport const A = ({ href }: RouterLinkProps) => <a href={href} />;`;
    const old = suggest({ "a.tsx": code }, { version: "0.14.0" });
    expect(hits(old)).toEqual([]);
    expect(old.find((check) => check.id === ID)?.status).toBe("skip");
  });

  it("只读 RouterLinkProps 字段、函数体里没有 JSX 的辅助函数不是适配,不报", () => {
    const code = `${TYPES}\nexport function linkTestId(props: RouterLinkProps) { return props.testId ?? props.href; }\nexport const label = ({ href }: RouterLinkProps) => href;`;
    expect(hits(suggest({ "a.tsx": code }))).toEqual([]);
  });
});
