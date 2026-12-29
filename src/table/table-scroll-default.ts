// 表格缺省横向滚动(叶子模块):`table-scroll` / `density-table` 从这里取,不经列装饰器;`table-columns` 同名再导出。

/**
 * Horizontal scrolling for every list table.
 *
 * Without `scroll.x` antd uses `table-layout: auto`: columns get squeezed below
 * their `width` and both headers and cells start wrapping. `max-content` lets
 * each column hold its width and scrolls horizontally when they do not fit.
 *
 * 这条规矩只管桌面与显式 `mobile="table"` 的表格:手机(视口 < 48rem)上 `ClientTable` /
 * `DataTable` 默认换成 `TableCards`,不再横向滚动(见 `table-cards.tsx`)。
 */
export const TABLE_SCROLL = { x: "max-content" } as const;
