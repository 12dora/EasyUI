import type { AnyExtension, Mark, Node } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { renderCodeBlockMarkdown, renderLinkMarkdown } from "./markdown-escape";
import { isAllowedLinkHref } from "./markdown-safety";
import { createResolvedImage } from "./resolved-image";

/**
 * StarterKit with escaping Markdown serializers for code blocks (fence longer
 * than any backtick run inside) and links (escaped destination / title). The
 * child extensions are only reachable through StarterKit, so they are swapped
 * inside its `addExtensions`.
 */
const SafeStarterKit = StarterKit.extend({
  addExtensions() {
    return (this.parent?.() ?? []).map((extension: AnyExtension) => {
      if (extension.name === "codeBlock") return (extension as Node).extend({ renderMarkdown: renderCodeBlockMarkdown });
      if (extension.name === "link") return (extension as Mark).extend({ renderMarkdown: renderLinkMarkdown });
      return extension;
    });
  },
});

export interface MarkdownExtensionOptions {
  getPlaceholder(): string;
  getAllowedImageSchemes(): readonly string[];
}

/**
 * Extension set limited to what round-trips through Markdown: no underline
 * (no Markdown syntax), images stored by source, GFM tables. Links pasted as
 * HTML or autolinked must pass the same URL policy as imported Markdown.
 *
 * Getters are read lazily so the host can change copy / policy without the
 * editor being recreated.
 */
export function createMarkdownExtensions(options: MarkdownExtensionOptions): AnyExtension[] {
  return [
    SafeStarterKit.configure({
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow" },
        isAllowedUri: (url, ctx) => ctx.defaultValidate(url) && isAllowedLinkHref(url),
      },
    }),
    createResolvedImage(options.getAllowedImageSchemes),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({ placeholder: () => options.getPlaceholder() }),
    Markdown,
  ];
}
