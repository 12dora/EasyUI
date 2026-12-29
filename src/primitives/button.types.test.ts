/**
 * 类型回归:Button 的 `inline`(行内链接)只配 `variant="link"`,不配 `iconOnly`。
 * 真正的检查在类型检查阶段(`pnpm exec tsc --noEmit -p tsconfig.type-tests.json`),运行期是空操作。
 */
import { describe, expect, it } from "vitest";

import type { ButtonProps } from "./button";

describe("Button inline 的类型约束", () => {
  it("只能与 variant=link 同用,不能与 iconOnly 同用", () => {
    const ok: ButtonProps = { variant: "link", inline: true };
    const plain: ButtonProps = { variant: "outline", inline: false };
    // @ts-expect-error inline 只配 variant="link"
    const outline: ButtonProps = { variant: "outline", inline: true };
    // @ts-expect-error inline 必须显式写 variant="link"
    const missing: ButtonProps = { inline: true };
    // @ts-expect-error inline 不配 iconOnly
    const icon: ButtonProps = { variant: "link", inline: true, iconOnly: true, "aria-label": "打开" };
    expect([ok, plain, outline, missing, icon]).toHaveLength(5);
  });
});
