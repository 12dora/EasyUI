// @vitest-environment happy-dom
/**
 * 用户风险:邮件里的标记被当成网页执行、链接可点、焦点进入字段后找不到出处、次数用完仍能识别、
 * 未授权时连文件入口也没了、换看另一封后填的内容丢失、不合要求的文件被悄悄丢掉。
 */
import { act, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { CONTACT, byId, installAiHooks, mountAi, must, press, type } from "./ai-assistant.test-support";
import { AiAssistantSurface } from "./assistant-surface";
import type { AiAssistantSurfaceProps, AiDetail, AiInboxItem } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installAiHooks();

const MARKUP = `您好 <img src=x onerror="window.hacked=1"><a href="https://example.com">链接</a>\n联系人王小明`;
const DETAIL: AiDetail = { id: "m1", source: { title: "询价", from: "示例公司", at: "2026-10-12T10:42:00+08:00", text: MARKUP }, run: { id: "r1", state: "done" }, proposals: [CONTACT, { ...CONTACT, id: "p9", title: "新建询价", dependsOn: ["p1"] }] };
const NEW: AiDetail = { id: "m2", source: { title: "订单" }, proposals: [] };
const ITEMS: AiInboxItem[] = [
  { id: "m1", title: "询价", at: "2026-10-12T10:42:00+08:00", state: "done", pending: 2 },
  { id: "m2", title: "订单", at: "2026-10-11T10:42:00+08:00", files: ["PO.pdf"] },
];

function handlers() {
  return { onApply: vi.fn(async () => ({ ok: true as const })), onDismiss: vi.fn(async () => undefined), onRecognise: vi.fn(async () => undefined), onSubmitFiles: vi.fn(async () => undefined), onSubmitText: vi.fn(async () => undefined) };
}

function Host({ over, ...actions }: ReturnType<typeof handlers> & { over: Partial<AiAssistantSurfaceProps> }) {
  const [selectedId, setSelectedId] = useState<string | null>("m1");
  return (
    <AiAssistantSurface segment="mail" onSegmentChange={() => undefined} query="" onQueryChange={() => undefined} items={ITEMS} selectedId={selectedId} onSelect={setSelectedId}
      detail={selectedId === "m1" ? DETAIL : NEW} locale="zh-CN" testId="ai" {...actions} {...over} />
  );
}

async function surface(over: Partial<AiAssistantSurfaceProps> = {}) {
  const actions = handlers();
  await mountAi(<Host {...actions} over={over} />);
  return actions;
}

const row = (id: string) => must(`ai-list-${id}`);

describe("AiAssistantSurface", () => {
  it("原文只按纯文字显示:标记原样可见,不产生图片与链接", async () => {
    await surface();
    const source = must("ai-detail-source");
    expect(source.textContent).toContain(`<img src=x onerror="window.hacked=1">`);
    expect(source.querySelectorAll("img,a,script")).toHaveLength(0);
  });

  it("字段获得焦点:原文里标出对应的一段", async () => {
    await surface();
    expect(document.querySelector("[data-part='ai-evidence']")).toBeNull();
    await act(async () => must("ai-detail-proposal-p1-name").focus());
    expect(document.querySelector("[data-part='ai-evidence']")?.textContent).toBe("联系人王小明");
  });

  it("前一项写入后,依赖它的随即可以确认", async () => {
    await surface();
    expect(must("ai-detail-proposal-p9").textContent).toContain("请先处理「新增联系人」");
    await click(must("ai-detail-proposal-p1-confirm"));
    await settle();
    expect(must("ai-detail-proposal-p9").textContent).not.toContain("请先处理");
    expect(must("ai-detail-count").textContent).toBe("1 项待确认");
  });

  it("上下键在列表里移动,Enter 打开;未识别的给「识别」", async () => {
    const { onRecognise } = await surface();
    row("m1").focus();
    await press(row("m1"), "ArrowDown");
    expect(document.activeElement).toBe(row("m2"));
    expect(row("m1").getAttribute("aria-current")).toBe("true");
    await click(row("m2"));
    expect(row("m2").getAttribute("aria-current")).toBe("true");
    await click(must("ai-detail-recognise"));
    expect(must("ai-detail-recognise").textContent).toContain("识别");
    expect(onRecognise).toHaveBeenCalledWith("m2", false);
  });

  it("换看另一封再回来,填的内容还在", async () => {
    await surface();
    await type("ai-detail-proposal-p1-name", "李明");
    await click(row("m2"));
    expect(byId("ai-detail-proposal-p1")).toBeNull();
    await click(row("m1"));
    expect((must("ai-detail-proposal-p1-name") as HTMLInputElement).value).toBe("李明");
  });

  it("次数用完:不能识别,并写明原因", async () => {
    const { onRecognise } = await surface({ limit: { used: 50, total: 50, reason: "daily" } });
    expect(must("ai").textContent).toContain("今日识别次数已用完");
    await click(must("ai-detail-recognise"));
    expect(onRecognise).not.toHaveBeenCalled();
  });

  it("未授权:邮件处给授权入口,文件与文字入口照常", async () => {
    await surface({ connection: "consent", connectHref: "https://example.com/consent" });
    expect(must("ai-connect-action").getAttribute("href")).toBe("https://example.com/consent");
    expect(byId("ai-list")).toBeNull();
    expect(byId("ai-intake-choose")).not.toBeNull();
    expect(byId("ai-intake-paste")).not.toBeNull();
  });

  it("拖入不支持的文件:整批不提交并说明;合格的提交", async () => {
    const { onSubmitFiles } = await surface();
    const drop = async (names: string[]) => {
      const event = new Event("drop", { bubbles: true, cancelable: true });
      const files = names.map((name) => new File(["x"], name));
      Object.defineProperty(event, "dataTransfer", { value: { files } });
      await act(async () => row("m1").dispatchEvent(event));
      await settle();
    };
    await drop(["报价.pdf", "a.zip"]);
    expect(must("ai-intake-problem").textContent).toContain("不支持的文件类型：a.zip");
    expect(onSubmitFiles).not.toHaveBeenCalled();
    await drop(["报价.pdf"]);
    expect(onSubmitFiles).toHaveBeenCalledTimes(1);
    expect(byId("ai-intake-problem")).toBeNull();
  });

  it("粘贴文字:空白不能提交,失败保留内容", async () => {
    const onSubmitText = vi.fn(async () => { throw new Error("offline"); });
    await surface({ onSubmitText });
    await click(must("ai-intake-paste"));
    expect((must("ai-intake-dialog-submit") as HTMLButtonElement).disabled).toBe(true);
    await type("ai-intake-dialog-text", "报价 100");
    await click(must("ai-intake-dialog-submit"));
    await settle();
    expect(onSubmitText).toHaveBeenCalledWith("报价 100");
    expect(must("ai-intake-dialog").textContent).toContain("提交失败，请重试");
    expect((must("ai-intake-dialog-text") as HTMLTextAreaElement).value).toBe("报价 100");
  });
});
