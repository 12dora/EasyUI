"use client";

import { useId, useLayoutEffect, useState, type CSSProperties } from "react";

import { CopyButton } from "./copy-button";
import type { PortalContainer } from "./portal";
import { TRUNCATION_FOCUS_CLASS, TruncationPopover, truncationTriggerProps, useTruncationTooltip, type TruncationTooltip } from "./truncated-text";
import { useElementSize } from "./use-element-size";
import { maskUserinfo, splitUrl, type UrlParts, type UrlTextScheme } from "./url-text-model";

export { isHttpUrl, maskUserinfo, splitUrl, type SplitUrlOptions, type UrlParts, type UrlTextScheme } from "./url-text-model";

export interface UrlTextProps {
  /** 完整地址,原样显示(不规范化);空串什么都不显示。 */
  value: string;
  /** 地址与它同源(协议 + 主机 + 端口,不分大小写)时只显示路径:同一应用的一串地址用。 */
  base?: string;
  /** 缺省 `auto`:隐去 `https://`(`http://` 照显);`always` 总显示协议。 */
  scheme?: UrlTextScheme;
  /** 尾随只图标的复制按钮,复制完整 `value`。缺省 false。 */
  copyable?: boolean;
  /** 同 `TruncatedText`:放在按钮 / 链接里传 `false`。缺省 true。 */
  focusable?: boolean;
  /** 全文浮层挂载目标。 */
  container?: PortalContainer;
  className?: string;
  /** 根节点 data-test-id;浮层 `${testId}-tooltip`,复制按钮 `${testId}-copy`。 */
  testId?: string;
}

/** 一个省略号的宽度:中段 / 来源收到底时至少留这么宽,看得出那里省掉了东西。 */
const MARK = 1.25;

/**
 * 收缩优先级(flex-shrink 权重):先收路径中段,再收查询串,再收来源;最后一段不参与收缩,只在它自己就宽过
 * 「整行减去前面各段的省略号宽」时被 `max-width` 截住并末尾省略。很短的中段(≤ 2 字)不收,免得整段消失。
 */
function partStyle(name: "head" | "query" | "origin" | "tail", text: string, parts: UrlParts): CSSProperties {
  if (name === "head") return text.length <= 2 ? { flexShrink: 0 } : { flexShrink: 10000, minWidth: `${MARK}em` };
  if (name === "query") return { flexShrink: 100 };
  if (name === "origin") return text.length <= 2 ? { flexShrink: 0 } : { flexShrink: 1, minWidth: `${MARK}em` };
  const reserved = [parts.head, parts.origin].filter((part) => part.length > 0).length * MARK;
  return { flexShrink: 0, maxWidth: reserved ? `calc(100% - ${reserved}em)` : "100%" };
}

const PART_CLASS = "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap";

function anyPartCut(node: HTMLElement): boolean {
  const parts = node.querySelectorAll<HTMLElement>("[data-url-part]");
  for (const part of Array.from(parts)) if (part.scrollWidth > part.clientWidth + 1) return true;
  return node.scrollWidth > node.clientWidth + 1;
}

/** 任一段被省略即算截断(各段自己收缩,根节点本身不溢出)。 */
function useUrlTruncated(node: HTMLElement | null, shown: string): boolean {
  const [truncated, setTruncated] = useState(false);
  const size = useElementSize(node, { box: "border", shared: true });
  // `shown` 是显示出来的各段拼起来的文字:值、`base`、`scheme` 任一变了都重量。
  useLayoutEffect(() => {
    if (node) setTruncated(anyPartCut(node));
  }, [node, size, shown]);
  return truncated;
}

function Part({ name, text, parts, className = "" }: { name: "head" | "query" | "origin" | "tail"; text: string; parts: UrlParts; className?: string }) {
  if (!text) return null;
  const style = partStyle(name, text, parts);
  return (
    <span data-url-part={name} className={`${PART_CLASS} ${className}`.trim()} style={style}>
      {text}
    </span>
  );
}

/** 显示出来的各段(只是视觉;读屏文本另给)。`UrlField` 的显示层也用它(不带浮层与复制)。 */
export function UrlVisualParts({ parts }: { parts: UrlParts }) {
  if (parts.kind === "plain") {
    return (
      <span data-url-part="plain" className={PART_CLASS}>
        {parts.text}
      </span>
    );
  }
  return (
    <>
      <Part name="origin" text={parts.origin} parts={parts} className="text-ink-soft" />
      <Part name="head" text={parts.head} parts={parts} />
      <Part name="tail" text={parts.tail} parts={parts} />
      <Part name="query" text={parts.query} parts={parts} className="text-ink-soft" />
    </>
  );
}

function testIdOf(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/** 值节点的触发属性:真被截断且可聚焦时 `role="group"` + 名字取隐藏的全文(只读一遍)+ 焦点环。 */
function valueProps(focusable: boolean, truncated: boolean, tooltip: TruncationTooltip, selfId: string, textId: string) {
  const reachable = truncated && focusable;
  return {
    trigger: truncationTriggerProps(focusable, truncated, { role: "group" }, tooltip, selfId),
    named: reachable ? { "aria-labelledby": textId } : {},
    ring: reachable ? TRUNCATION_FOCUS_CLASS : "",
  };
}

function shownText(parts: UrlParts): string {
  return parts.kind === "plain" ? parts.text : `${parts.origin}${parts.head}${parts.tail}${parts.query}`;
}

function copyButtonOf(copyable: boolean, value: string, testId: string | undefined) {
  return copyable && value ? <CopyButton text={value} iconOnly size="sm" testId={testIdOf(testId, "copy")} /> : null;
}

/**
 * 只读地址:来源(协议 + 主机,淡色,`https://` 缺省隐去)+ 路径;放不下时省略路径中段(最后一段保留),
 * 认不出的串单行末尾省略。被截断时与 `TruncatedText` 同一套全文浮层(悬停 / 聚焦 / 触屏点按);永不撑出容器(`min-w-0`)。
 * 读屏读完整原值(视觉各段 `aria-hidden`,另有一份隐藏的全文;地址里的口令 `user:***@` 在显示、浮层与读屏里一律遮住,复制仍是原值)。
 */
export function UrlText({ value, base, scheme = "auto", copyable = false, focusable = true, container, className = "", testId }: UrlTextProps) {
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  const parts = splitUrl(value, { base, scheme });
  const truncated = useUrlTruncated(node, shownText(parts));
  const tooltip = useTruncationTooltip(node, truncated, focusable);
  const selfId = useId();
  const textId = useId();
  const { trigger, named, ring } = valueProps(focusable, truncated, tooltip, selfId, textId);
  const readable = maskUserinfo(value);
  return (
    <span
      data-part="url-text"
      data-test-id={testId}
      data-url-kind={parts.kind}
      data-truncated={truncated || undefined}
      className={`inline-flex min-w-0 max-w-full items-center gap-1 align-bottom ${className}`.trim()}
    >
      <span ref={setNode} id={selfId} dir="ltr" data-part="url-text-value" className={`relative flex min-w-0 overflow-hidden whitespace-nowrap ${ring}`.trim()} {...trigger} {...named}>
        <span aria-hidden="true" className="contents">
          <UrlVisualParts parts={parts} />
        </span>
        <span id={textId} className="sr-only">
          {readable}
        </span>
      </span>
      {copyButtonOf(copyable, value, testId)}
      <TruncationPopover tooltip={tooltip} container={container} testId={testIdOf(testId, "tooltip")}>
        <span dir="ltr" className="break-all">
          {readable}
        </span>
      </TruncationPopover>
    </span>
  );
}
