"use client";

import { Children, isValidElement, type ReactNode } from "react";

import type { MotionSpec } from "../motion-policy";
import { useStaggerEnter } from "../primitives/use-presence-list";

/** 错峰上下文:模板首次挂载时的入场规格;模板首帧之后才出现的子节点传 null,不播入场。 */
export interface TemplateStaggerArgs {
  spec: MotionSpec | null;
  enabled: boolean;
}

function TemplateStaggerItem({ spec, index, children }: { spec: MotionSpec | null; index: number; children: ReactNode }) {
  const enter = useStaggerEnter({ spec, parentEntry: true, index });
  return (
    <div className={enter ? `min-w-0 ${enter.className}` : "min-w-0"} style={enter?.style} onAnimationEnd={enter?.onAnimationEnd} data-part="template-stagger-item">
      {children}
    </div>
  );
}

/**
 * 主栏 / 侧栏直接子节点逐个包一层 `data-part="template-stagger-item"`,首次挂载按序错峰(序号从 0 起,
 * 只用 enter 规格的 stagger,不叠加区域序号)。关闭时原样返回,不包层。
 */
export function staggerChildNodes(children: ReactNode, { spec, enabled }: TemplateStaggerArgs): ReactNode {
  if (!enabled) return children;
  return Children.toArray(children).map((child, index) => (
    <TemplateStaggerItem key={isValidElement(child) && child.key !== null ? child.key : index} spec={spec} index={index}>
      {child}
    </TemplateStaggerItem>
  ));
}
