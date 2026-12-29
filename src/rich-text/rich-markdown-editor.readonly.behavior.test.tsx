// @vitest-environment happy-dom
/**
 * User risk: reviewers read submitted work logs. If read-only mode shows the
 * toolbar, stays editable, renders dimmed like `disabled`, or shows raw
 * `attachment:` sources, the submitted document reads as a broken form.
 */
import { act, StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { contentOf, mountRte, renderEditor } from "./rich-text-test-utils";
import type { RichMarkdownEditorProps } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function mountEditor(overrides: Partial<RichMarkdownEditorProps> = {}): Promise<MountedView> {
  view = await mountRte(overrides);
  return view;
}

function root(host: ParentNode): HTMLElement {
  const el = host.querySelector(".easy-rte");
  if (!(el instanceof HTMLElement)) throw new Error("Missing editor root");
  return el;
}

describe("RichMarkdownEditor — readOnly", () => {
  it("renders as a document: no toolbar, not editable, not dimmed", async () => {
    const { host } = await mountEditor({ value: "## Log\n\nDone **today**", readOnly: true });

    expect(host.querySelector(".easy-rte-toolbar")).toBeNull();
    expect(contentOf(host).getAttribute("contenteditable")).toBe("false");
    expect(contentOf(host).getAttribute("aria-readonly")).toBe("true");
    expect(root(host).getAttribute("data-disabled")).toBeNull();
    expect(root(host).getAttribute("data-readonly")).toBe("true");
    expect(contentOf(host).querySelector("h2")?.textContent).toBe("Log");
  });

  it("does not enforce a minimum height but keeps maxHeight", async () => {
    const { host } = await mountEditor({ value: "x", readOnly: true, maxHeight: "20rem" });
    const scroll = host.querySelector<HTMLElement>(".easy-rte-scroll");
    expect(scroll?.style.minHeight).toBe("");
    expect(scroll?.style.maxHeight).toBe("20rem");
  });

  it("resolves images through resolveImageSrc", async () => {
    const resolveImageSrc = vi.fn(() => "blob:resolved-1");
    const { host } = await mountEditor({ value: "![chart](attachment:1)", readOnly: true, resolveImageSrc });
    await settle();
    expect(resolveImageSrc).toHaveBeenCalledWith("attachment:1", { signal: expect.any(AbortSignal) });
    expect(host.querySelector(".easy-rte-image img")?.getAttribute("src")).toBe("blob:resolved-1");
  });

  it("never puts a stored source on an <img>: placeholder until resolved", async () => {
    let release: (url: string) => void = () => undefined;
    const resolveImageSrc = vi.fn(() => new Promise<string>((resolve) => (release = resolve)));
    const { host } = await mountEditor({ value: "![](attachment:att-1)", readOnly: true, resolveImageSrc });

    expect(host.querySelector(".easy-rte-image img")).toBeNull();
    expect(host.querySelector("img[src^='attachment:']")).toBeNull();
    expect(host.querySelector(".easy-rte-image-placeholder")).not.toBeNull();

    await act(async () => release("blob:att-1"));
    await settle();
    expect(host.querySelector(".easy-rte-image img")?.getAttribute("src")).toBe("blob:att-1");
    expect(host.querySelector("img[src^='attachment:']")).toBeNull();
  });

  it("aborts the resolver's signal when the editor unmounts", async () => {
    const signals: AbortSignal[] = [];
    const resolveImageSrc = vi.fn((_src: string, options?: { signal?: AbortSignal }) => {
      if (options?.signal) signals.push(options.signal);
      return new Promise<string>(() => undefined);
    });
    const mounted = await mountEditor({ value: "![](attachment:att-9)", readOnly: true, resolveImageSrc });
    await settle();
    expect(signals).toHaveLength(1);
    expect(signals[0].aborted).toBe(false);

    await mounted.unmount();
    view = null;
    expect(signals[0].aborted).toBe(true);
  });

  it("never invokes the resolver with an already-aborted signal (StrictMode replay)", async () => {
    const abortedAtCall: boolean[] = [];
    const resolveImageSrc = (_src: string, options?: { signal?: AbortSignal }) => {
      abortedAtCall.push(options?.signal?.aborted ?? false);
      return "blob:ok";
    };
    view = await mount(<StrictMode>{renderEditor({ value: "![](attachment:early)", readOnly: true, resolveImageSrc })}</StrictMode>);
    await settle();
    expect(abortedAtCall.length).toBeGreaterThan(0);
    expect(abortedAtCall.every((aborted) => !aborted)).toBe(true);
    expect(view.host.querySelector(".easy-rte-image img")?.getAttribute("src")).toBe("blob:ok");
  });

  it("aborts the previous request and ignores its result when the source changes", async () => {
    const pending = new Map<string, { signal: AbortSignal; release: (url: string) => void }>();
    const resolveImageSrc = (src: string, options?: { signal?: AbortSignal }) =>
      new Promise<string>((release) => pending.set(src, { signal: options?.signal as AbortSignal, release }));
    const mounted = await mountEditor({ value: "![](attachment:a)", readOnly: true, resolveImageSrc });
    await settle();
    const first = pending.get("attachment:a");
    expect(first?.signal.aborted).toBe(false);

    await mounted.rerender(renderEditor({ value: "![](attachment:b)", readOnly: true, resolveImageSrc }));
    await settle();
    expect(first?.signal.aborted).toBe(true);
    await act(async () => first?.release("blob:stale"));
    await settle();
    expect(mounted.host.querySelector("img[src='blob:stale']")).toBeNull();
    await act(async () => pending.get("attachment:b")?.release("blob:b"));
    await settle();
    expect(mounted.host.querySelector(".easy-rte-image img")?.getAttribute("src")).toBe("blob:b");
  });

  it("without a resolver shows a placeholder, not an attachment: src", async () => {
    const { host } = await mountEditor({ value: "![](attachment:att-2)", readOnly: true });
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector(".easy-rte-image-placeholder")).not.toBeNull();
  });

  it("serialized HTML keeps stored sources off src", async () => {
    const { host } = await mountEditor({ value: "![](attachment:att-3)", readOnly: true });
    const html = (contentOf(host) as HTMLElement & { editor?: { getHTML(): string } }).editor?.getHTML() ?? "";
    expect(html).not.toMatch(/\ssrc="attachment:/);
    expect(html).toContain('data-src="attachment:att-3"');
  });

  it("opens links in a new tab", async () => {
    const { host } = await mountEditor({ value: "[site](https://example.com)", readOnly: true });
    const link = contentOf(host).querySelector("a");
    expect(link?.getAttribute("href")).toBe("https://example.com");
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  it("becomes editable again with a toolbar when readOnly is switched off", async () => {
    const mounted = await mountEditor({ value: "Hello", readOnly: true });
    await mounted.rerender(renderEditor({ value: "Hello", readOnly: false }));
    await settle();

    expect(mounted.host.querySelector(".easy-rte-toolbar")).not.toBeNull();
    expect(contentOf(mounted.host).getAttribute("contenteditable")).toBe("true");
    expect(root(mounted.host).getAttribute("data-readonly")).toBeNull();
    expect(mounted.host.querySelector<HTMLElement>(".easy-rte-scroll")?.style.minHeight).toBe("16rem");
  });
});
