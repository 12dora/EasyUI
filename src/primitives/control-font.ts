/**
 * 控件文字的字号 + 行高档(库内用,不进公开入口):与 `CONTROL_SIZE_CLASS[size].field` 里的字号类逐字相同
 * (control-font.test.ts 锁定),给「叠在输入框上、必须与输入框文字像素一致」的层用(`UrlField` / `UrlInput` 的显示态叠层)。
 * sm / md 正文 14/22、lg 16/24、2xs 微字 12/14(粗指针下回到 sm 的正文 14/22);粗指针下的 16px 字号由 theme.css 的
 * `pointer: coarse` 块统一改(输入框与叠层同一条规则)。类名必须是完整字面量,Tailwind 才扫得到。
 */
import type { ControlSize } from "../control-size";

export const CONTROL_FONT_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "text-micro pointer-coarse:text-body",
  sm: "text-body",
  md: "text-body",
  lg: "text-body-plus",
};

/** antd 输入框的字体族取 antd 的 `fontFamily` 令牌(= `FONT.sans` = `var(--font-sans)`),不随外层容器继承;原生字段走 preflight 的 `font: inherit`。 */
export const ANTD_CONTROL_FONT_FAMILY_CLASS = "font-sans";
