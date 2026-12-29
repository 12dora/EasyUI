/**
 * 统一图标入口。字形来自 Lucide(https://lucide.dev,ISC 许可,见 LICENSE-lucide.txt)。
 * 尺寸/描边规则与 lucide-react 一致,宿主混用时观感相同。
 *
 * 对齐规则:放在文字行内时依赖 `align-[-0.125em]` 与文字基线对齐;
 * 放在 flex 行里时由父级 `items-center` 居中,不要再额外加 margin 微调。
 */
import { glyphs, type IconGlyph } from "./glyphs";
import { ICON_SIZES, ICON_STROKE, type IconSize } from "./icon-metrics";

export { ICON_SIZES, ICON_STROKE, type IconSize };

export interface IconProps {
  glyph: IconGlyph;
  /** 像素尺寸,默认 16。 */
  size?: IconSize;
  /** 描边宽度,默认 1.75。 */
  strokeWidth?: number;
  className?: string;
  /** 有含义的独立图标才传;传了即 role="img",否则对读屏隐藏。 */
  label?: string;
  testId?: string;
}

export function Icon({
  glyph,
  size = ICON_SIZES.md,
  strokeWidth = ICON_STROKE,
  className,
  label,
  testId,
}: IconProps) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      data-icon={glyph}
      data-test-id={testId}
      className={["inline-block shrink-0 align-[-0.125em]", className].filter(Boolean).join(" ")}
      {...a11y}
    >
      {glyphs[glyph]}
    </svg>
  );
}

export { glyphs, type IconGlyph };
