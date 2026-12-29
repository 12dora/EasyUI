"use client";

/**
 * 按需加载的 `FieldHelp`(内部模块):Checkbox / Switch 只有给了 `help` 才拉取说明浮层的代码,
 * 不带说明的勾选 / 开关不把浮层、定位与 Escape 接线打进首屏包。
 * 加载期间(或分包加载失败时)渲染同尺寸的静态 ? 与常驻的 `hidden` 说明正文(同一 id):
 * 揭示时行宽不跳,控件的 aria-describedby 从第一帧起就有效。
 */
import type { FieldHelpProps } from "./field-help";
import { HelpGlyph, HelpTriggerPlaceholder } from "./help-trigger-box";
import { lazyPart } from "./lazy-part";

export const LazyFieldHelp = /* @__PURE__ */ lazyPart<FieldHelpProps>(() => import("./field-help").then((module) => module.FieldHelp), {
  fallback: (props) => (
    <HelpTriggerPlaceholder icon={<HelpGlyph />} part="field-help" descriptionId={props.descriptionId}>
      {props.children}
    </HelpTriggerPlaceholder>
  ),
});
