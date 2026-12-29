import type { GalleryGroup, GalleryPage } from "./types";

/* 陈列站导航搜索:按页面标题、概述、路由 id、本页覆盖的组件名过滤(不区分大小写)。纯函数,单测直接测。 */

export function pageMatches(page: GalleryPage, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [page.title, page.summary ?? "", page.id, ...page.covers].some((text) => text.toLowerCase().includes(q));
}

export function filterGroups(
  groups: ReadonlyArray<{ group: GalleryGroup; pages: GalleryPage[] }>,
  query: string,
): Array<{ group: GalleryGroup; pages: GalleryPage[] }> {
  return groups
    .map(({ group, pages }) => ({ group, pages: pages.filter((page) => pageMatches(page, query)) }))
    .filter((entry) => entry.pages.length > 0);
}
