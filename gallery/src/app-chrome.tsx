import { useHotkey } from "@easy-enterprise/ui/hotkeys";
import { Disclosure } from "@easy-enterprise/ui/primitives/disclosure";
import { useEscapeCapture } from "@easy-enterprise/ui/primitives/escape-capture";
import { Input } from "@easy-enterprise/ui/primitives/field";
import { SegmentedToggle, type SegmentedToggleOption } from "@easy-enterprise/ui/primitives/segmented-toggle";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import { filterGroups } from "./nav-search";
import { GALLERY_GROUPS, galleryPagesByGroup, GITHUB_REPO_URL, resolveDocUrl, resolveSourceUrl } from "./registry";
import type { GalleryGroup, GalleryPage, GalleryWidth } from "./types";

/* 陈列站外壳:左侧可折叠导航(桌面)/ 顶部页面选择(手机)、宽度切换、页头。 */

const WIDTH_OPTIONS: readonly SegmentedToggleOption<GalleryWidth>[] = [
  { value: "fluid", label: "自适应" },
  { value: "phone", label: "手机 390" },
];

const NAV_OPEN_GROUPS_KEY = "gallery.nav.open-groups";
const KNOWN_GROUPS = new Set<string>(GALLERY_GROUPS);

function readStoredOpenGroups(): Set<GalleryGroup> | null {
  try {
    const raw = window.sessionStorage.getItem(NAV_OPEN_GROUPS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return new Set(parsed.filter((item): item is GalleryGroup => typeof item === "string" && KNOWN_GROUPS.has(item)));
  } catch {
    return null;
  }
}

function writeStoredOpenGroups(groups: ReadonlySet<GalleryGroup>): void {
  try {
    window.sessionStorage.setItem(NAV_OPEN_GROUPS_KEY, JSON.stringify([...groups]));
  } catch {
    // 隐私模式或无存储环境静默回退
  }
}

function groupOfPage(groups: ReadonlyArray<{ group: GalleryGroup; pages: GalleryPage[] }>, activeId: string): GalleryGroup | null {
  return groups.find(({ pages }) => pages.some((page) => page.id === activeId))?.group ?? null;
}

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

/** 左侧分组折叠态:初次只展开当前页所在组;访问期内保留用户展开/收起选择;切到别的组时顺带展开目标组。 */
function useNavOpenGroups(activeGroup: GalleryGroup | null) {
  const [openGroups, setOpenGroups] = useState<Set<GalleryGroup>>(() => {
    const stored = readStoredOpenGroups();
    if (stored) return stored;
    return new Set(activeGroup ? [activeGroup] : []);
  });

  const previousGroupRef = useRef<GalleryGroup | null>(activeGroup);
  useEffect(() => {
    if (activeGroup && activeGroup !== previousGroupRef.current) {
      previousGroupRef.current = activeGroup;
      setOpenGroups((prev) => {
        if (prev.has(activeGroup)) return prev;
        const next = new Set(prev);
        next.add(activeGroup);
        writeStoredOpenGroups(next);
        return next;
      });
    }
  }, [activeGroup]);

  const setGroupOpen = (group: GalleryGroup, open: boolean) => {
    setOpenGroups((prev) => {
      if (prev.has(group) === open) return prev;
      const next = new Set(prev);
      if (open) next.add(group);
      else next.delete(group);
      writeStoredOpenGroups(next);
      return next;
    });
  };

  return { openGroups, setGroupOpen };
}

export function GalleryNav({ activeId, devMode }: { activeId: string; devMode: boolean }) {
  const [query, setQuery] = useState("");
  const allGroups = useMemo(() => galleryPagesByGroup({ includeMaintainer: devMode }), [devMode]);
  const activeGroup = useMemo(() => groupOfPage(allGroups, activeId), [allGroups, activeId]);
  const { openGroups, setGroupOpen } = useNavOpenGroups(activeGroup);
  const isSearching = query.trim() !== "";
  const groups = useMemo(() => filterGroups(allGroups, query), [allGroups, query]);

  return (
    <aside
      className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r border-hairline bg-paper md:block"
      data-part="gallery-nav"
    >
      <div className="flex h-12 items-center justify-between gap-2 px-4">
        <span className="text-card-title font-semibold text-ink">EasyUI 组件陈列</span>
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="easy-hit text-caption text-action hover:underline"
          data-test-id="gallery-nav-github"
        >
          GitHub
        </a>
      </div>
      <NavSearch query={query} onQueryChange={setQuery} />
      <nav className="flex flex-col gap-1 px-2 pb-6" aria-label="组件页面">
        {groups.length === 0 ? (
          <div className="px-2 text-caption text-ink-faint" data-test-id="gallery-nav-empty">
            无匹配页面
          </div>
        ) : null}
        {groups.map(({ group, pages }) => (
          <Disclosure
            key={group}
            title={group}
            extra={String(pages.length)}
            size="sm"
            open={isSearching || openGroups.has(group)}
            onOpenChange={(next) => {
              if (!isSearching) setGroupOpen(group, next);
            }}
            triggerClassName="px-2 py-1 text-ink-soft font-medium"
            bodyClassName="flex flex-col gap-0.5 pl-4 pt-1 pb-1"
            testId={`gallery-nav-group-${group}`}
          >
            {pages.map((page) => (
              <NavLink key={page.id} page={page} active={page.id === activeId} />
            ))}
          </Disclosure>
        ))}
      </nav>
    </aside>
  );
}

function NavLink({ page, active }: { page: GalleryPage; active: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  const tone = active ? "bg-paper-deep font-medium text-ink" : "text-ink-soft hover:bg-paper-deep hover:text-ink";
  return (
    <a
      ref={ref}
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
function PhonePagePicker({ activeId, devMode }: { activeId: string; devMode: boolean }) {
  const groups = useMemo(() => galleryPagesByGroup({ includeMaintainer: devMode }), [devMode]);
  const hasActive = groups.some(({ pages }) => pages.some((page) => page.id === activeId));
  const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
    if (event.target.value) window.location.hash = `#/${event.target.value}`;
  };
  return (
    <select
      className="h-7 min-w-0 flex-1 rounded-[var(--radius-control,2px)] border border-hairline pl-2 pr-7 text-body text-ink md:hidden"
      value={hasActive ? activeId : ""}
      onChange={onChange}
      aria-label="组件页面"
      data-test-id="gallery-page-picker"
    >
      {groups.map(({ group, pages }) => (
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
  devMode: boolean;
}

export function GalleryToolbar({ activeId, width, onWidthChange, devMode }: GalleryToolbarProps) {
  return (
    <div
      className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b border-hairline bg-paper px-4 md:gap-3"
      data-part="gallery-toolbar"
    >
      <PhonePagePicker activeId={activeId} devMode={devMode} />
      <div className="ml-auto flex shrink-0 items-center gap-2 md:gap-3">
        <SegmentedToggle value={width} options={WIDTH_OPTIONS} onChange={onWidthChange} aria-label="舞台宽度" testId="gallery-width" />
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="easy-hit shrink-0 text-caption text-action hover:underline md:hidden"
          data-test-id="gallery-toolbar-github"
        >
          GitHub
        </a>
      </div>
    </div>
  );
}

/** 页头:标题 + 一句话概述 + 右侧「文档」「源码」链接 + 折叠的「包含组件 N」。 */
export function GalleryPageHeader({ page }: { page: GalleryPage }) {
  return (
    <header className="flex min-w-0 flex-col gap-1.5" data-part="gallery-page-header">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="min-w-0 text-page-title font-semibold text-ink">{page.title}</h1>
        <div className="flex shrink-0 items-center gap-3">
          {page.doc ? (
            <a
              href={resolveDocUrl(page.doc)}
              target="_blank"
              rel="noreferrer"
              className="easy-hit text-caption text-ink-soft hover:text-action hover:underline"
              data-test-id="gallery-page-doc"
            >
              文档
            </a>
          ) : null}
          <a
            href={resolveSourceUrl(page.id)}
            target="_blank"
            rel="noreferrer"
            className="easy-hit text-caption text-ink-soft hover:text-action hover:underline"
            data-test-id="gallery-page-source"
          >
            源码
          </a>
        </div>
      </div>
      {page.summary ? (
        <p className="max-w-[40em] text-body text-ink-soft" data-part="gallery-page-summary">
          {page.summary}
        </p>
      ) : null}
      {page.covers.length > 0 ? (
        <Disclosure
          key={page.id}
          title={`包含组件 ${page.covers.length}`}
          size="sm"
          defaultOpen={false}
          triggerClassName="text-ink-faint hover:text-ink-soft"
          testId="gallery-page-covers"
        >
          <p className="break-words font-mono text-caption text-ink-faint">{page.covers.join(" · ")}</p>
        </Disclosure>
      ) : null}
    </header>
  );
}
