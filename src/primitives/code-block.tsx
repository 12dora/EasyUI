"use client";

import { useEffect, type CSSProperties } from "react";

import { resolveUiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { CopyButton, type CopyButtonProps } from "./copy-button";
import { COPY_BUTTON_LABEL_CATALOG } from "./copy-button-labels";

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量;本仓库不带 Node 类型,只声明用到的那一点。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

export type CodeBlockOverflow = "wrap" | "scroll";

/** 复制槽:`true` = 仅图标的 `CopyButton`;对象 = 透传给 `CopyButton`(文案、尺寸、`onCopied`……,`text` 恒为 `code`)。 */
export type CodeBlockCopy = boolean | Omit<CopyButtonProps, "text">;

export interface CodeBlockProps {
  /** 只读文本(curl 示例、一次性密钥、配置片段);原样显示,不做高亮。 */
  code: string;
  /**
   * 长行:`wrap`(缺省)在任意字符处换行,不出现横向滚动(密钥、URL 一眼看全);
   * `scroll` 保留原样的行,横向滚动(多行命令、缩进有意义的片段)。
   */
  overflow?: CodeBlockOverflow;
  /** 最大高度(数字为 px,或任意 CSS 长度);超出时块内纵向滚动。缺省随内容。 */
  maxHeight?: number | string;
  /** 右上角复制按钮(复用 `CopyButton`,失败时同样弹手动复制框)。缺省不画。 */
  copy?: CodeBlockCopy;
  /**
   * 块的读屏名(如「请求示例」):给了即 `role="region"`;可滚动(`overflow="scroll"` 或 `maxHeight`)且有名字时块可聚焦,键盘能滚动。
   * 可滚动却没给 `label` 时开发期警告一次(无名的可聚焦区域读屏只念「区域」)。复制按钮的读屏名也带上它(「复制请求示例」)。
   */
  label?: string;
  /** 语言标记,只写到 `data-language`(宿主样式 / 测试用),不做高亮。 */
  language?: string;
  className?: string;
  /** 根节点测试标识;`<pre>` 为 `${testId}-code`,复制按钮为 `${testId}-copy`。 */
  testId?: string;
}

const ROOT_CLASS = "relative min-w-0 max-w-full";
const PRE_CLASS =
  "m-0 min-w-0 rounded-[var(--radius-control)] border border-hairline bg-paper-subtle px-3 py-2 font-mono text-caption leading-relaxed text-ink";
const OVERFLOW_CLASS: Record<CodeBlockOverflow, string> = {
  wrap: "whitespace-pre-wrap break-all",
  scroll: "overflow-x-auto whitespace-pre",
};
/** 给右上角的仅图标复制按钮让位。 */
const COPY_GUTTER_CLASS = "pr-10";
const COPY_SLOT_CLASS = "absolute right-1 top-1";

function testIdOf(testId: string | undefined, suffix: string): string | undefined {
  return testId ? `${testId}-${suffix}` : undefined;
}

function copyPropsOf(copy: CodeBlockCopy | undefined): Omit<CopyButtonProps, "text"> | null {
  if (!copy) return null;
  return copy === true ? {} : copy;
}

/** 复制按钮的缺省读屏名带上块名:「复制请求示例」/ "Copy Request sample";宿主 `labels.copy` 仍优先。 */
function useCopyLabels(copyProps: Omit<CopyButtonProps, "text"> | null, label: string | undefined): CopyButtonProps["labels"] {
  const locale = resolveUiLocale(copyProps?.locale, useUiLocale(), "zh-CN");
  if (!copyProps || !label || copyProps.labels?.copy !== undefined) return copyProps?.labels;
  const word = COPY_BUTTON_LABEL_CATALOG[locale].copy;
  return { ...copyProps.labels, copy: locale === "en" ? `${word} ${label}` : `${word}${label}` };
}

/** 开发期:可滚动却没有名字。 */
function useWarnUnlabelledScroll(scrollable: boolean, label: string | undefined): void {
  const missing = scrollable && !label;
  useEffect(() => {
    if (missing && process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console -- 开发期接线提示
      console.warn("[EasyUI] <CodeBlock> 可滚动(overflow=\"scroll\" / maxHeight)却没有 label:键盘无法聚焦滚动,读屏不知道这块是什么。传 label(如「请求示例」)。");
    }
  }, [missing]);
}

/** `<pre>` 的类与可访问属性:可滚动且有名字才可聚焦(axe scrollable-region-focusable;无名的可聚焦区域读屏只念「区域」)。 */
function preAttributes(overflow: CodeBlockOverflow, scrollable: boolean, label: string | undefined, withCopy: boolean) {
  return {
    className: `${PRE_CLASS} ${OVERFLOW_CLASS[overflow]}${withCopy ? ` ${COPY_GUTTER_CLASS}` : ""}`,
    tabIndex: scrollable && label ? 0 : undefined,
    role: label ? "region" : undefined,
    "aria-label": label,
  };
}

/** 只读等宽文本块:细描边 + 控件圆角 + 浅底;可限高滚动,可带复制按钮。 */
export function CodeBlock({ code, overflow = "wrap", maxHeight, copy, label, language, className, testId }: CodeBlockProps) {
  const copyProps = copyPropsOf(copy);
  const limited = maxHeight !== undefined;
  const scrollable = limited || overflow === "scroll";
  useWarnUnlabelledScroll(scrollable, label);
  const copyLabels = useCopyLabels(copyProps, label);
  const style: CSSProperties | undefined = limited ? { maxHeight, overflowY: "auto" } : undefined;
  return (
    <div className={`${ROOT_CLASS} ${className ?? ""}`.trim()} data-part="code-block" data-language={language} data-test-id={testId}>
      <pre
        {...preAttributes(overflow, scrollable, label, copyProps !== null)}
        style={style}
        data-part="code-block-pre"
        data-overflow={overflow}
        data-test-id={testIdOf(testId, "code")}
      >
        <code>{code}</code>
      </pre>
      {copyProps ? (
        <div className={COPY_SLOT_CLASS}>
          <CopyButton iconOnly size="xs" {...copyProps} labels={copyLabels} text={code} testId={copyProps.testId ?? testIdOf(testId, "copy")} />
        </div>
      ) : null}
    </div>
  );
}
