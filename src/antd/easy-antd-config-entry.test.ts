/**
 * 用户风险:宿主只要 antd 主题上下文,却从 `./antd` 引入 `EasyAntdConfig`,
 * 把选择器、表单浮层、地址选择等整批拉进首包。子路径 `./antd/config` 必须指向轻量实现,
 * 且它的运行时依赖里不能出现这些重模块。
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { importClosure, REPO_ROOT } from "../import-closure.test-support";

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")) as { exports: Record<string, string> };

const HEAVY = /(entity-picker|field-adapter|form-overlay|form-field|address-picker|steps-form|guide-tour|tree-picker|period-picker|\/antd\/index\.tsx$)/;

describe("@easy-enterprise/ui/antd/config", () => {
  const target = pkg.exports["./antd/config"];

  // 只读源码，不执行模块：动态 import 会在用例里冷转换 antd 与 cssinjs，主机繁忙时超过 5 s。
  it("子路径指向存在的 easy-antd-config 源文件并导出 EasyAntdConfig", () => {
    expect(target).toBe("./src/antd/easy-antd-config.tsx");
    const file = path.join(REPO_ROOT, target!);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8")).toMatch(/^export function EasyAntdConfig\b/m);
  });

  it("运行时依赖不含选择器、表单浮层与 antd 桶入口", () => {
    const closure = importClosure(target!.replace(/^\.\//, "")).files;
    expect(closure).toContain("src/antd/theme.ts");
    expect(closure.filter((file) => HEAVY.test(`/${file}`))).toEqual([]);
  });
});
