"use client";

import type { CSSProperties, ReactNode } from "react";

type PanelPadding = "none" | "sm" | "md" | "lg";

const PADDING_CLASS: Record<PanelPadding, string> = {
  none: "",
  sm: "p-3",
  // md 随「行距」(= Card md 内边距 `--ui-card-pad`,紧凑 12、宽松 16)。
  md: "p-[var(--ui-card-pad,16px)]",
  lg: "p-5",
};

export function PanelSurface({
  children,
  padding = "md",
  className = "",
  style,
  testId,
}: {
  children: ReactNode;
  padding?: PanelPadding;
  className?: string;
  style?: CSSProperties;
  testId?: string;
}) {
  return (
    <div className={`paper-card ${PADDING_CLASS[padding]} ${className}`} style={style} data-part="panel" data-test-id={testId}>
      {children}
    </div>
  );
}
