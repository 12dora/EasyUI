import { useHotkey } from "@easy-enterprise/ui/hotkeys";
import { useEscapeCapture } from "@easy-enterprise/ui/primitives/escape-capture";
import { Input } from "@easy-enterprise/ui/primitives/field";
import { SegmentedToggle, type SegmentedToggleOption } from "@easy-enterprise/ui/primitives/segmented-toggle";
import { useRef, useState, type ChangeEvent } from "react";

import { filterGroups } from "./nav-search";
import { galleryPagesByGroup } from "./registry";
import type { GalleryPage, GalleryWidth } from "./types";

/* 陈列站外壳:左侧导航(桌面)/ 顶部页面选择(手机)、宽度切换、页头。 */

const WIDTH_OPTIONS: readonly SegmentedToggleOption<GalleryWidth>[] = [
  { value: "fluid", label: "自适应" },
  { value: "phone", label: "手机 390" },
];

/** 导航搜索框:「/」聚焦(useHotkey),Esc 清空(走库的 Esc 层栈,浮层在上时让给浮层)。 */
function NavSearch({ query, onQueryChange }: { query: string; onQueryChange: (query: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  // page 作用域:浮层打开时挂起、输入框 / 输入法组字中不触发(useHotkey 的统一规则)。
  useHotkey("slash", () => ref.current?.focus(), { description: "搜索页面或组件" });
  useEscapeCapture(focused && query !== "", () => onQueryChange(""));
  return (
    <div className="px-4 pb-3">
      <Input
        ref={ref}
        type="search"
        size="sm"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="搜索页面或组件  /"
        aria-label="搜索页面或组件"
        testId="gallery-nav-search"
      />
    </div>
  );
}

export function GalleryNav({ activeId }: { activeId: string }) {
  const [query, setQuery] = useState("");
  const groups = filterGroups(galleryPagesByGroup(), query);
  return (
    <aside
      className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r border-hairline bg-paper md:block"
      data-part="gallery-nav"
    >
      <div className="flex h-12 items-center justify-between gap-2 px-4">
        <span className="text-card-title font-semibold text-ink">EasyUI 组件陈列</span>
        <a href="https://github.com/12dora/EasyUI" target="_blank" rel="noreferrer" className="text-caption text-action hover:underline" data-test-id="gallery-nav-github">
          GitHub
        </a>
      </div>
      <NavSearch query={query} onQueryChange={setQuery} />
      <nav className="flex flex-col gap-4 px-2 pb-6" aria-label="组件页面">
        {groups.length === 0 ? <div className="px-2 text-caption text-ink-faint" data-test-id="gallery-nav-empty">无匹配页面</div> : null}
        {groups.map(({ group, pages }) => (
          <div key={group} className="flex flex-col gap-1">
            <div className="px-2 text-caption text-ink-faint">{group}</div>
            {pages.map((page) => (
              <NavLink key={page.id} page={page} active={page.id === activeId} />
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function NavLink({ page, active }: { page: GalleryPage; active: boolean }) {
  const tone = active ? "bg-paper-deep font-medium text-ink" : "text-ink-soft hover:bg-paper-deep hover:text-ink";
  return (
    <a
      href={`#/${page.id}`}
      className={`rounded-[var(--radius-control,2px)] px-2 py-1 text-body ${tone}`}
      aria-current={active ? "page" : undefined}
      data-gallery-link={page.id}
      data-test-id={`gallery-nav-${page.id}`}
    >
      {page.title}
    </a>
  );
}

/** 手机上没有侧栏,改用原生下拉选页面。 */
function PhonePagePicker({ activeId }: { activeId: string }) {
  const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
    window.location.hash = `#/${event.target.value}`;
  };
  return (
    <select
      className="h-7 min-w-0 flex-1 rounded-[var(--radius-control,2px)] border border-hairline pl-2 pr-7 text-body text-ink md:hidden"
      value={activeId}
      onChange={onChange}
      aria-label="组件页面"
      data-test-id="gallery-page-picker"
    >
      {galleryPagesByGroup().map(({ group, pages }) => (
        <optgroup key={group} label={group}>
          {pages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.title}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export interface GalleryToolbarProps {
  activeId: string;
  width: GalleryWidth;
  onWidthChange: (width: GalleryWidth) => void;
}

export function GalleryToolbar({ activeId, width, onWidthChange }: GalleryToolbarProps) {
  return (
    <div
      className="sticky top-0 z-10 flex h-12 items-center gap-3 border-b border-hairline bg-paper px-4"
      data-part="gallery-toolbar"
    >
      <PhonePagePicker activeId={activeId} />
      <div className="ml-auto shrink-0">
        <SegmentedToggle value={width} options={WIDTH_OPTIONS} onChange={onWidthChange} aria-label="舞台宽度" testId="gallery-width" />
      </div>
    </div>
  );
}

/** 页头:页面标题 + 本页覆盖的导出名。 */
export function GalleryPageHeader({ page }: { page: GalleryPage }) {
  return (
    <header className="flex min-w-0 flex-col gap-1" data-part="gallery-page-header">
      <h1 className="text-page-title font-semibold text-ink">{page.title}</h1>
      {page.covers.length > 0 ? (
        <p className="break-words font-mono text-caption text-ink-faint">{page.covers.join(" · ")}</p>
      ) : null}
    </header>
  );
}
