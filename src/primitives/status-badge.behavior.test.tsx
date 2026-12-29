// @vitest-environment happy-dom
/**
 * User risk: the same status must read the same colour in every host, and never the blue
 * accent; a forgotten label must still show something rather than an empty pill.
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { defineStatusMap, registerStatusCatalog, STATUS_KIND, StatusBadge, statusKindOf, type StatusKind } from "./status-badge";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const TONE_MARK: Record<StatusKind, string> = {
  draft: "text-ink-faint",
  pending: "--status-pending-ink",
  progress: "--bond",
  success: "--evergreen-ink",
  danger: "--signal-ink",
  archived: "text-ink-faint",
  neutral: "bg-paper-soft",
  none: "text-ink-soft",
};

async function render(status: string, extra: Partial<Parameters<typeof StatusBadge>[0]> = {}) {
  view = await mount(<StatusBadge status={status} labels={{ approved: "已通过" }} testId="sb" {...extra} />);
  // 没有包裹层:data-part / data-kind / testId 直接落在 Badge 这枚 span 上。
  const root = byTestId(view.host, "sb");
  return { root, pill: root };
}

describe("StatusBadge", () => {
  it.each(Object.keys(TONE_MARK) as StatusKind[])("kind %s maps to its tone", async (kind) => {
    const { root, pill } = await render("x", { kindOf: () => kind });
    expect(root.dataset.kind).toBe(kind);
    expect(pill.className).toContain(TONE_MARK[kind]);
    expect(pill.className).not.toContain("--amber");
    // 只有 none 是纯文字,其余都是徽标(带边框)。
    expect(pill.className.includes("border")).toBe(kind !== "none");
    await view?.unmount();
    view = null;
  });

  it("carries data attributes and the label", async () => {
    const { root, pill } = await render("approved");
    expect(root.dataset.part).toBe("status-badge");
    expect(root.dataset.status).toBe("approved");
    expect(root.dataset.kind).toBe("none");
    expect(pill.textContent).toBe("已通过");
  });

  it("falls back to the raw key when a label is missing", async () => {
    const { pill } = await render("weird_state");
    expect(pill.textContent).toBe("weird_state");
  });

  it("renders a single span (no contents wrapper)", async () => {
    const { root } = await render("approved");
    expect(view!.host.querySelectorAll("span")).toHaveLength(1);
    expect(root.tagName).toBe("SPAN");
    expect(root.className).not.toContain("contents");
    expect(root.childElementCount).toBe(0);
  });

  it("kindOf override wins over the catalogs", async () => {
    const { root } = await render("approved", { kindOf: () => "danger" });
    expect(root.dataset.kind).toBe("danger");
  });
});

describe("statusKindOf", () => {
  it("is case-insensitive and accepts SCREAMING_SNAKE", () => {
    expect(statusKindOf("IN_REVIEW")).toBe("pending");
    expect(statusKindOf("Approved")).toBe("none");
    expect(statusKindOf("open")).toBe("pending");
    expect(statusKindOf("nope")).toBe("neutral");
  });

  it("seeds only valid kinds", () => {
    const kinds = new Set(Object.keys(TONE_MARK));
    for (const v of Object.values(STATUS_KIND)) expect(kinds.has(v)).toBe(true);
  });

  it("terminal / off states are plain text (none), matching ActiveBadge off, and covers the legacy seeds", () => {
    for (const k of ["inactive", "DISABLED", "archived", "closed", "cancelled", "canceled", "withdrawn"]) expect(statusKindOf(k)).toBe("none");
    expect(statusKindOf("draft")).toBe("draft");
    for (const s of ["accepted", "confirmed", "issued", "invoiced"]) expect(statusKindOf(s)).toBe("none");
    expect(statusKindOf("sent")).toBe("progress");
    expect(statusKindOf("VOIDED")).toBe("danger");
  });

  it("never paints an ordinary or terminal state as a pill; states needing action stay badges", () => {
    for (const s of ["approved", "active", "enabled", "published", "paid", "completed", "confirmed", "done", "delivered", "succeeded"]) {
      expect(statusKindOf(s)).toBe("none");
    }
    expect(Object.values(STATUS_KIND)).not.toContain("success");
    for (const [s, kind] of [["pending", "pending"], ["running", "progress"], ["failed", "danger"], ["overdue", "danger"]] as const) {
      expect(statusKindOf(s)).toBe(kind);
    }
  });

  it("normalises catalog keys once: spaces / dashes / case match, misses stay neutral", () => {
    const off = registerStatusCatalog({ "Wait Audit": "pending", "AUDIT-FAILED": "danger" });
    expect(statusKindOf("WAIT_AUDIT")).toBe("pending");
    expect(statusKindOf("wait-audit")).toBe("pending");
    expect(statusKindOf("audit_failed")).toBe("danger");
    expect(statusKindOf("wait_other")).toBe("neutral");
    expect(statusKindOf("__proto__")).toBe("neutral");
    off();
    expect(statusKindOf("wait_audit")).toBe("neutral");
  });

  it("registered catalogs take precedence, most recent first, and unregister", () => {
    const a = registerStatusCatalog({ approved: "archived", custom: "progress" });
    const b = registerStatusCatalog({ CUSTOM: "danger" });
    expect(statusKindOf("approved")).toBe("archived");
    expect(statusKindOf("custom")).toBe("danger");
    b();
    expect(statusKindOf("custom")).toBe("progress");
    a();
    expect(statusKindOf("approved")).toBe("none");
    expect(statusKindOf("custom")).toBe("neutral");
  });
});

describe("defineStatusMap", () => {
  // 宿主在一处定义「状态 → 文案 + 色调」,页面只传 status;同一状态在所有页面同色同字。
  const ORDER = defineStatusMap({
    draft: { label: "草稿", tone: "muted" },
    "Wait-Pay": { label: "待付款", tone: "warning" },
    shipping: { label: "配送中", tone: "progress" },
    paid: { label: "已付款", tone: "success" },
    voided: { label: "已作废", tone: "danger" },
    held: { label: "暂缓", tone: "pending" },
  });

  it("maps semantic tones to kinds; progress is the indigo in-progress kind (never the blue accent), muted is archived", () => {
    expect(ORDER.kindOf("draft")).toBe("archived");
    expect(ORDER.kindOf("WAIT_PAY")).toBe("pending");
    expect(ORDER.kindOf("shipping")).toBe("progress");
    expect(ORDER.kindOf("paid")).toBe("success");
    expect(ORDER.kindOf("voided")).toBe("danger");
    // StatusKind 也可直接当 tone 写
    expect(ORDER.kindOf("held")).toBe("pending");
    // 表里没有的走内置表 / 登记目录
    expect(ORDER.kindOf("approved")).toBe("none");
    expect(ORDER.kindOf("nope")).toBe("neutral");
  });

  it("labels: exact key, then normalised key, then the raw status", () => {
    expect(ORDER.labelOf("Wait-Pay")).toBe("待付款");
    expect(ORDER.labelOf("wait pay")).toBe("待付款");
    expect(ORDER.labelOf("queued")).toBe("queued");
    expect(ORDER.labelOf("__proto__")).toBe("__proto__");
  });

  it("is frozen", () => {
    expect(Object.isFrozen(ORDER)).toBe(true);
    expect(Object.isFrozen(ORDER.entries)).toBe(true);
  });

  it("StatusBadge map= renders the mapped label and tone", async () => {
    view = await mount(<StatusBadge status="WAIT_PAY" map={ORDER} testId="sbm" />);
    const root = byTestId(view.host, "sbm");
    expect(root.textContent).toBe("待付款");
    expect(root.dataset.kind).toBe("pending");
    expect(root.dataset.status).toBe("WAIT_PAY");
    expect(root.className).toContain(TONE_MARK.pending);
    expect(root.className).not.toContain("--amber");
  });

  it("tone none renders plain muted text: no pill, no border, no badge part, label and data attributes kept", async () => {
    const MAP = defineStatusMap({ normal: { label: "正常", tone: "none" }, "Wait-Pay": { label: "待付款", tone: "warning" } });
    expect(MAP.kindOf("NORMAL")).toBe("none");
    view = await mount(
      <>
        <StatusBadge status="normal" map={MAP} testId="sbn" />
        <StatusBadge status="wait_pay" map={MAP} testId="sbw" />
      </>,
    );
    const plain = byTestId(view.host, "sbn");
    expect(plain.tagName).toBe("SPAN");
    expect(plain.textContent).toBe("正常");
    expect(plain.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft");
    expect(plain.dataset.part).toBe("status-badge");
    expect(plain.dataset.kind).toBe("none");
    expect(plain.dataset.status).toBe("normal");
    expect(plain.className).not.toContain("border");
    expect(plain.className).not.toContain("text-caption");
    // 窄 flex 槽里中文不能被挤成一字一行
    expect(plain.className).toContain("whitespace-nowrap");
    expect(plain.className).toContain("shrink-0");
    expect(plain.childElementCount).toBe(0);
    // 同一张表里需要处理的状态仍是徽标。
    expect(byTestId(view.host, "sbw").className).toContain("border");
  });

  it("kindOf returning none on the labels form also renders plain text", async () => {
    const { root } = await render("approved", { kindOf: () => "none" });
    expect(root.dataset.kind).toBe("none");
    expect(root.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft");
    expect(root.textContent).toBe("已通过");
  });

  it("StatusBadge map= with a progress tone uses the indigo progress tone, not the accent", async () => {
    view = await mount(<StatusBadge status="shipping" map={ORDER} testId="sbi" />);
    const root = byTestId(view.host, "sbi");
    expect(root.className).toContain(TONE_MARK.progress);
    expect(root.className).not.toContain("--amber");
  });
});
