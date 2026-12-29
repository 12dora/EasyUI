/**
 * `suggest-badge-usage` 的属性徽标 / Delta 缺 caption / antd Tag 用例(与 easy-ui/badge-usage 同一份判定,
 * 其余徽标用例见 doctor.suggest.test.mjs)。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";

function suggest(sources, version) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }) };
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: [{ dir: "apps/web" }] });
}

function hits(checks, id) {
  return checks.filter((check) => check.id === id && check.status === "warn");
}

describe("suggest-badge-usage — 属性 / Delta / antd Tag", () => {
  const V13 = "0.13.0";

  it("属性徽标(含题型 / 角色 / 范围 / 标签)、Delta 缺 caption、antd Tag 带 color,与 easy-ui/badge-usage 同一份判定", () => {
    const code = [
      'import { Badge, Delta } from "@easy-enterprise/ui";',
      'import { Tag } from "antd";',
      'export const A = () => <Field label="题型"><Badge variant="category" tone="plum">多选</Badge></Field>;',
      'export const cols = [{ title: "数据范围", dataIndex: "x", render: (v: string) => <Badge tone="neutral">{v}</Badge> }];',
      'export const B = () => <Delta value={0.05} />;',
      'export const C = () => <Delta value={0.05} caption="较上月" />;',
      'export const D = () => <Tag color="blue">管理员</Tag>;',
      'export const E = () => <Tag closable color="blue" onClose={f}>{label}</Tag>;',
      'export const F = (props: object) => <Delta {...props} />;',
      'export const G = (props: object) => <Tag color="blue" {...props}>x</Tag>;',
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V13), "suggest-badge-usage");
    expect(found.map((check) => check.line)).toEqual([3, 4, 5, 7]);
    expect(found[0]?.detail).toContain("属性「题型」");
    expect(found[1]?.detail).toContain("属性「数据范围」");
    expect(found[2]?.detail).toContain("没有 caption");
    expect(found[2]?.fix).toContain("caption");
    expect(found[3]?.detail).toContain("antd <Tag color>");
  });
});
