"use client";

/**
 * 地址输入的共用骨架(库内用,不进公开入口):`UrlField`(antd,`./antd`)与企业界面里的原生版 `UrlInput` 共用同一套
 * 显示态叠层 + 下方动作行,行为只有一份。
 * - 未聚焦且有值:输入框文字透明,叠一层来源 + 路径(放不下省略路径中段;不带浮层);叠层不接指针,点它就是点输入框。
 *   这时输入框带 `title` = 原值(鼠标悬停看全文);聚焦后不带,读屏不会把值再当描述读一遍。
 * - 聚焦(含只读:键盘用户聚焦即可看到 / 选中完整原值;禁用不可聚焦):去掉叠层,输入框显示原串。
 * - 输入框是 `type="text"` + `inputMode="url"`:不用 `type="url"`,否则浏览器原生校验会在 antd 表单里静默拦下提交、
 *   还会去掉首尾空白;校验留给宿主规则。
 * - `actions` 排在控件下方一行,永不与输入框同排。
 * - 叠层文字与输入框文字像素一致(0.72.1):字号 / 行高取与输入框同一档的控件字号类(`CONTROL_FONT_CLASS`,= `CONTROL_SIZE_CLASS.field`
 *   里的字号类),antd 版再取 antd 的字体族(`font-sans`);字重 / 字距与输入框一样从外层继承;粗指针下的 16px 由 theme.css 同一条规则给。
 *   叠层盖住输入框的边框盒、行盒垂直居中(输入框上下内边距对称),聚焦 / 失焦时文字基线不动。`UrlText` 单独用时照旧继承所在文字的字号。
 */

import { useEffect, useRef, useState, type CSSProperties, type FocusEvent, type FocusEventHandler, type ReactNode, type Ref, type RefObject } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import { useControlSize, type ControlSize } from "../control-size";
import { CONTROL_FONT_CLASS } from "./control-font";
import { Input, type InputProps } from "./field";
import { useFieldContext } from "./field-context";
import { UrlVisualParts } from "./url-text";
import { maskUserinfo, splitUrl, type UrlTextScheme } from "./url-text-model";

export interface UrlControlFrameProps {
  /** 是否显示态(叠 UrlText)。 */
  display: boolean;
  value: string;
  base?: string;
  scheme?: UrlTextScheme;
  disabled?: boolean;
  /** 叠层的水平内边距类:与输入框文字起点对齐。 */
  insetClass: string;
  /** 叠层的字号 / 行高 / 字体族类:与输入框文字同一档(`CONTROL_FONT_CLASS[size]`,antd 版另加 `font-sans`)。 */
  fontClass: string;
  actions?: ReactNode;
  testId?: string;
  className?: string;
  rootRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}

function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/** 显示态下输入框文字透明(叠层代替它显示;`WebkitTextFillColor` 管住自动填充与 WebKit 禁用态),编辑态原样。 */
export function urlInputStyle(display: boolean, style?: CSSProperties): CSSProperties | undefined {
  return display ? { ...style, color: "transparent", WebkitTextFillColor: "transparent" } : style;
}

/** 输入框的公共属性:文字输入 + 地址键盘;`title` 只在显示态给;`autoComplete` 宿主显式值优先,缺省关。 */
export function urlInputAttrs(display: boolean, value: string, autoComplete?: string) {
  return { type: "text", inputMode: "url", autoComplete: inputAutoComplete(autoComplete, undefined), spellCheck: false, title: display && value ? maskUserinfo(value) : undefined } as const;
}

/**
 * 聚焦状态:聚焦(且未禁用)即编辑态。聚焦中被禁用 / 改只读时浏览器不一定发 blur,
 * 这两个属性变化时按 `document.activeElement` 重新核对,不会卡在编辑态。
 */
export function useUrlEditing(
  own: { readOnly?: boolean; disabled?: boolean; onFocus?: FocusEventHandler<HTMLInputElement>; onBlur?: FocusEventHandler<HTMLInputElement> },
  rootRef: RefObject<HTMLElement | null>,
) {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    const active = typeof document === "undefined" ? null : document.activeElement;
    setFocused(Boolean(root && active && root.contains(active) && active.tagName === "INPUT"));
  }, [own.disabled, own.readOnly, rootRef]);
  const onFocus = (event: FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    own.onFocus?.(event);
  };
  const onBlur = (event: FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    own.onBlur?.(event);
  };
  return { editing: focused && !own.disabled, onFocus, onBlur };
}

export function UrlControlFrame({ display, value, base, scheme, disabled, insetClass, fontClass, actions, testId, className = "", rootRef, children }: UrlControlFrameProps) {
  const tone = disabled ? "text-ink-faint" : "text-ink";
  return (
    <div ref={rootRef} data-part="url-field" data-state={display ? "display" : "edit"} className={`flex w-full min-w-0 flex-col gap-2 ${className}`.trim()}>
      {/* flex:输入框是 flex 项,外框高 = 输入框边框盒(行内块输入框会带行盒支柱,外框高出半像素,叠层中线跟着偏)。 */}
      <div className="relative flex min-w-0 *:min-w-0">
        {children}
        {display ? (
          <span
            aria-hidden="true"
            data-part="url-field-display"
            data-test-id={partTestId(testId, "display")}
            className={`pointer-events-none absolute inset-0 flex min-w-0 items-center overflow-hidden ${insetClass} ${fontClass} ${tone}`}
          >
            <span dir="ltr" className="flex min-w-0 overflow-hidden whitespace-nowrap">
              <UrlVisualParts parts={splitUrl(value, { base, scheme })} />
            </span>
          </span>
        ) : null}
      </div>
      {actions ? (
        <div data-part="url-field-actions" data-test-id={partTestId(testId, "actions")} className="flex flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

/** 原生输入框的文字起点 = `CONTROL_SIZE_CLASS.field` 的内边距 + 1px 描边(比 antd 少 1px)。 */
const NATIVE_INSET_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "px-[5px] pointer-coarse:px-[9px]",
  sm: "px-[9px]",
  md: "px-[11px]",
  lg: "px-[13px]",
};

export interface UrlInputProps extends Omit<InputProps, "value" | "onChange" | "type" | "children"> {
  value: string;
  onChange?: (value: string) => void;
  actions?: ReactNode;
  base?: string;
  scheme?: UrlTextScheme;
  /** 落在根节点(`data-part="url-field"`)上的类;输入框自己的类用 `className`。 */
  rootClassName?: string;
}

/** 原生版地址输入(企业界面用,不依赖 antd):行为同 `UrlField`。`testId` 落在输入框上。 */
export function UrlInput({ value, onChange, actions, base, scheme, rootClassName, style, ...rest }: UrlInputProps) {
  const field = useFieldContext();
  const size = useControlSize(rest.size ?? field?.size);
  const root = useRef<HTMLDivElement | null>(null);
  const { editing, onFocus, onBlur } = useUrlEditing(rest, root);
  const display = !editing && value !== "";
  return (
    <UrlControlFrame display={display} value={value} base={base} scheme={scheme} disabled={rest.disabled} insetClass={NATIVE_INSET_CLASS[size]} fontClass={CONTROL_FONT_CLASS[size]} actions={actions} testId={rest.testId} className={rootClassName} rootRef={root}>
      <Input
        {...rest}
        {...urlInputAttrs(display, value, rest.autoComplete)}
        value={value}
        style={urlInputStyle(display, style)}
        onChange={(event) => onChange?.(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </UrlControlFrame>
  );
}
