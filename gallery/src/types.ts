import type { ComponentType } from "react";

/** 左侧导航的分组(按用途排布);顺序即导航顺序。 */
export const GALLERY_GROUPS = [
  "概览",
  "应用外壳",
  "布局",
  "表单",
  "表格",
  "数据展示",
  "图表",
  "反馈",
  "文档与文件",
  "企业功能",
  "基础",
] as const;

export type GalleryGroup = (typeof GALLERY_GROUPS)[number];

export interface GalleryPage {
  /** 路由 id(`#/<id>`),kebab-case,全站唯一。 */
  id: string;
  /** 导航与页头标题(面向访客 ≤ 10 字,无代码)。 */
  title: string;
  group: GalleryGroup;
  /** 页头一句话概述(所有面向访客的页面必填,≤ 25 字)。 */
  summary?: string;
  /** 对应文档的仓库相对路径或 `#锚点`(只写 `#锚点` 时默认指向 `docs/COMPONENTS.md`);仅当文档有对应章节时填写。 */
  doc?: string;
  /** 仅面向维护者的页面:默认不出现在导航、手机选择器与搜索中(仅 `?dev=1` 时显示),直链仍可打开。 */
  maintainer?: boolean;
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
