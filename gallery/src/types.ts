import type { ComponentType } from "react";

/** 左侧导航的分组;顺序即导航顺序。 */
export const GALLERY_GROUPS = [
  "基础",
  "布局",
  "数据展示",
  "表单",
  "反馈",
  "导航与外壳",
  "表格",
  "富文本",
  "企业设置",
  "模板",
] as const;

export type GalleryGroup = (typeof GALLERY_GROUPS)[number];

export interface GalleryPage {
  /** 路由 id(`#/<id>`),kebab-case,全站唯一。 */
  id: string;
  title: string;
  group: GalleryGroup;
  /** 本页演示到的公共导出名(组件名);覆盖率检查按它核对。 */
  covers: readonly string[];
  /** 整屏展示页(如示例应用):占满陈列区视口,不包外边距与陈列页头。 */
  fullViewport?: boolean;
  /** 懒加载:注册表本身不引入任何组件,覆盖率单测与 Playwright 可以直接 import。 */
  load: () => Promise<{ default: ComponentType }>;
}

/** 舞台宽度:自适应 = 跟随窗口;phone = 固定 390px,手机版式不必缩窗口。 */
export type GalleryWidth = "fluid" | "phone";

/** 解析后的 hash 路由:`#/card?break=footer` → { id: "card", params: break=footer }。 */
export interface GalleryRoute {
  id: string;
  params: URLSearchParams;
}
