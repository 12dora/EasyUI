import type { UiLocale } from "../label-locale";

/** 工具条按钮的 key;`hiddenControls` 用它挑出不显示的按钮。 */
export type RichTextControl =
  | "undo"
  | "redo"
  | "heading2"
  | "heading3"
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "codeBlock"
  | "link"
  | "image"
  | "table"
  | "horizontalRule";

/** 业务表单用不到的技术排版按钮(行内代码、代码块、表格、分隔线),可直接传给 `hiddenControls`。 */
export const RICH_TEXT_BASIC_CONTROLS_HIDDEN = ["code", "codeBlock", "table", "horizontalRule"] as const satisfies readonly RichTextControl[];

/** Copy for every visible string / accessible name inside the editor. The host owns the language. */
export interface RichMarkdownEditorLabels {
  /** Accessible name of the toolbar group. */
  toolbar: string;
  undo: string;
  redo: string;
  heading2: string;
  heading3: string;
  bold: string;
  italic: string;
  strike: string;
  code: string;
  bulletList: string;
  orderedList: string;
  blockquote: string;
  codeBlock: string;
  link: string;
  image: string;
  horizontalRule: string;
  /** Inserts a 3×3 table with a header row. */
  table: string;
  /** Accessible name of the in-table action group. */
  tableTools: string;
  tableAddRow: string;
  tableAddColumn: string;
  tableDeleteRow: string;
  tableDeleteColumn: string;
  tableDelete: string;
  /** Label / placeholder of the link URL input. */
  linkPrompt: string;
  linkApply: string;
  linkRemove: string;
  linkCancel: string;
  /** Shown when the URL is not http(s) or mailto. */
  linkInvalid: string;
  /** Toolbar status while an image upload is in flight. */
  uploading: string;
  /** Fallback alt / accessible name for images without alt text (also the loading placeholder name). */
  imageAlt: string;
}

/** What the host's upload returns: the Markdown image source to store, e.g. `attachment:<id>`. */
export interface RichMarkdownImageUpload {
  src: string;
  alt?: string;
}

export interface RichMarkdownEditorProps {
  /** Markdown source. */
  value: string;
  /** Receives Markdown after each user edit (never on initial load or external `value` sync). */
  onChange(markdown: string): void;
  placeholder?: string;
  disabled?: boolean;
  /**
   * Document-style presentation for reading submitted content: no toolbar, not editable,
   * no field chrome, full opacity, height follows content (`maxHeight` still scrolls).
   * Images resolve through `resolveImageSrc`; links open in a new tab. Can be toggled at runtime.
   */
  readOnly?: boolean;
  /** Toolbar button, paste and drop of image files call this; the returned `src` is written into Markdown. */
  onUploadImage?: (file: File) => Promise<RichMarkdownImageUpload>;
  /** Called when `onUploadImage` rejects or returns a source outside `allowedImageSchemes` / http(s). */
  onUploadError?: (error: unknown) => void;
  /**
   * Image source schemes accepted besides http(s), e.g. `["attachment:"]`. Images with any other
   * source (imported Markdown, pasted HTML, upload results) are dropped, keeping their alt text.
   */
  allowedImageSchemes?: readonly string[];
  /**
   * Display-time resolver for stored image sources (e.g. `attachment:<id>` → blob URL). The host owns blob lifetime.
   * `signal` aborts when the image unmounts or its source changes; pass it on to `resolveStoredSrc(…, { signal })` or `fetch`.
   */
  resolveImageSrc?: (src: string, options?: { signal?: AbortSignal }) => string | Promise<string>;
  /** 缺省取 `RICH_TEXT_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<RichMarkdownEditorLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 不渲染的工具条按钮;整组都被隐藏时连同分隔线一起去掉,隐藏 `table` 也不再出现表格操作。默认全部显示。
   * 只管工具条按钮:Markdown 输入规则、快捷键和粘贴仍可能产生对应内容。 */
  hiddenControls?: readonly RichTextControl[];
  /**
   * 高度模式。`"auto"`(默认):内容区按 `minHeight` / `maxHeight` 伸缩。
   * `"fill"`:编辑器撑满父级 flex 列(根节点 `flex-1 min-h-0`,滚动区随之伸展),
   * 不再有默认 `minHeight`;父级需是有确定高度的 flex 列。
   */
  height?: "auto" | "fill";
  /** CSS length for the scroll area's minimum height. Default `16rem` (`height="fill"` 时默认不设). */
  minHeight?: string;
  /** CSS length for the scroll area's maximum height. Unbounded when omitted. */
  maxHeight?: string;
  /** Id of the editable content element. */
  id?: string;
  /** Accessible name of the editable area (a `<label htmlFor>` does not name a contenteditable). */
  "aria-label"?: string;
  /** Id(s) of the element(s) naming the editable area, e.g. the host Field label's id. */
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  /**
   * → 根节点 `data-test-id`,默认 `"rte"`。子部件:`${testId}-<按钮键>`(如 `-bold`)、`-toolbar`、`-uploading`、
   * `-link-bar` / `-link-input` / `-link-apply` / `-link-remove` / `-link-cancel` / `-link-error`、`-table-tools`、`-<表格操作键>`、`-image-input`。
   */
  testId?: string;
  /** 根节点追加的类。 */
  className?: string;
  /** 追加到工具条(`.easy-rte-toolbar`)的类。 */
  toolbarClassName?: string;
  /** 追加到内容滚动区(`.easy-rte-scroll`)的类。 */
  contentClassName?: string;
}
