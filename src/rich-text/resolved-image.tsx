"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Image } from "@tiptap/extension-image";
import { mergeAttributes } from "@tiptap/react";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { parseImageMarkdown, renderImageMarkdown } from "./markdown-escape";
import { isAllowedImageSrc, isDisplayableImageSrc } from "./markdown-safety";

/**
 * Image node whose Markdown `src` (e.g. `attachment:<id>`) is stored as-is and
 * only resolved for display. The resolver comes from React context so the
 * host can swap it without recreating the editor.
 */
export interface ImageDisplayContextValue {
  resolveImageSrc?: (src: string, options?: { signal?: AbortSignal }) => string | Promise<string>;
  /** Accessible name of the placeholder and fallback alt. */
  imageAlt: string;
}

export const ImageDisplayContext = createContext<ImageDisplayContextValue>({ imageAlt: "" });

type Resolved = { src: string; url: string | null };

/** Resolves `src` through the host resolver; `null` url while pending or on failure. */
function useResolvedSrc(src: string): string | null {
  const { resolveImageSrc } = useContext(ImageDisplayContext);
  const [resolved, setResolved] = useState<Resolved | null>(null);

  useEffect(() => {
    if (!resolveImageSrc || !src) return;
    // Unmount / src change aborts the request itself, so a stale load stops instead of only being ignored.
    const controller = new AbortController();
    const { signal } = controller;
    Promise.resolve()
      .then(() => {
        // Cleanup can run before this microtask (StrictMode replay): never start work for a discarded effect.
        if (signal.aborted) return null;
        return resolveImageSrc(src, { signal });
      })
      .then(
        (url) => {
          if (!signal.aborted) setResolved({ src, url });
        },
        () => {
          if (!signal.aborted) setResolved({ src, url: null });
        },
      );
    return () => controller.abort();
  }, [resolveImageSrc, src]);

  const url = resolveImageSrc ? (resolved?.src === src ? resolved.url : null) : src;
  // Never hand the browser a stored scheme (e.g. `attachment:`): CSP and a broken request.
  return isDisplayableImageSrc(url) ? url : null;
}

function ResolvedImageView({ node, selected }: ReactNodeViewProps) {
  const { imageAlt } = useContext(ImageDisplayContext);
  const src = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const alt = typeof node.attrs.alt === "string" && node.attrs.alt ? node.attrs.alt : "";
  const title = typeof node.attrs.title === "string" ? node.attrs.title : undefined;
  const url = useResolvedSrc(src);

  return (
    <NodeViewWrapper
      className="easy-rte-image"
      data-selected={selected ? "true" : undefined}
      data-src={src}
      data-drag-handle=""
    >
      {url ? (
        <img src={url} alt={alt} title={title} draggable={false} />
      ) : (
        <span className="easy-rte-image-placeholder" role="img" aria-label={alt || imageAlt} />
      )}
    </NodeViewWrapper>
  );
}

/**
 * Image node: React node view resolving the stored source, escaping Markdown
 * serializer, and HTML paste limited to the same source policy as Markdown.
 */
export function createResolvedImage(getAllowedSchemes: () => readonly string[]) {
  return Image.extend({
    parseHTML() {
      const allowed = (src: string | null) => isAllowedImageSrc(src, getAllowedSchemes());
      return [
        { tag: "img[src]", getAttrs: (element: HTMLElement) => (allowed(element.getAttribute("src")) ? null : false) },
        {
          // Our own serialized HTML (copy / getHTML) keeps stored sources in data-src.
          tag: "img[data-src]",
          getAttrs: (element: HTMLElement) => {
            const src = element.getAttribute("data-src");
            return allowed(src) ? { src } : false;
          },
        },
      ];
    },
    renderHTML({ HTMLAttributes }) {
      // Serialization creates real <img> elements in the page document, which the
      // browser fetches; stored sources go to data-src so no request is made.
      const { src, ...rest } = HTMLAttributes as Record<string, unknown>;
      const source = isDisplayableImageSrc(src) ? { src } : { "data-src": src };
      return ["img", mergeAttributes(this.options.HTMLAttributes, rest, source)];
    },
    parseMarkdown: parseImageMarkdown,
    renderMarkdown: renderImageMarkdown,
    addNodeView() {
      return ReactNodeViewRenderer(ResolvedImageView);
    },
  }).configure({ inline: false, allowBase64: false });
}
