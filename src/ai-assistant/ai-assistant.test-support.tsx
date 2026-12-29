/** 智能识别行为测试共用夹具:样例登记内容、挂载与查询。只给测试用,不进任何导出入口。 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { AiProposalCard } from "./proposal-card";
import type { AiApplyResult, AiProposal, AiProposalCardProps } from "./types";

export const CONTACT: AiProposal = {
  id: "p1",
  title: "新增联系人",
  subject: "王小明",
  state: "pending",
  fields: [
    { key: "name", label: "姓名", kind: "text", required: true },
    { key: "phone", label: "电话", kind: "text", existing: "100" },
  ],
  values: { name: "王小明", phone: "200" },
  evidence: { name: { quote: "联系人王小明" } },
};

export const RATES: AiProposal = {
  id: "p2",
  title: "登记示例单据",
  state: "pending",
  fields: [{ key: "rates", label: "运价", kind: "table", columns: [{ key: "port", label: "目的港", kind: "text", required: true }, { key: "price", label: "价格", kind: "money", required: true }] }],
  values: { rates: [{ port: "甲港", price: 100 }, { port: "乙港", price: null }, { port: "丙港", price: 300 }] },
};

let view: MountedView | null = null;

export function installAiHooks(): void {
  beforeEach(() => installReducedMotion(true));
  afterEach(async () => {
    await view?.unmount();
    view = null;
  });
}

export async function mountAi(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  await settle();
  return view;
}

/** 挂一张卡片;`refresh` 换上宿主新给的内容。 */
export async function card(proposal: AiProposal, over: Partial<AiProposalCardProps> = {}) {
  const onApply = vi.fn(async (): Promise<AiApplyResult> => ({ ok: true, target: { href: "/contacts/1", label: "查看联系人" } }));
  const onDismiss = vi.fn(async () => undefined);
  const node = (shown: AiProposal) => <AiProposalCard proposal={shown} onApply={onApply} onDismiss={onDismiss} locale="zh-CN" testId="card" {...over} />;
  const view = await mountAi(node(proposal));
  const refresh = async (next: AiProposal) => {
    await view.rerender(node(next));
    await settle();
  };
  return { onApply, onDismiss, refresh };
}

export const byId = (id: string): HTMLElement | null => document.body.querySelector<HTMLElement>(`[data-test-id='${id}']`);

export function must(id: string): HTMLElement {
  const found = byId(id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
}

/** 受控输入框写值:走原生 setter,React 才认。 */
export async function type(id: string, value: string): Promise<void> {
  const node = must(id);
  const input = (node.matches("input,textarea") ? node : node.querySelector("input")) as HTMLInputElement;
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

export async function press(node: Element, key: string, init: KeyboardEventInit = {}): Promise<void> {
  await act(async () => {
    node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });
  await settle();
}
