"use client";

import type { ReactNode } from "react";
import { Icon } from "../icons/icon";
import { renderRouterLink, type RouterLinkBehavior, type RouterLinkRenderBehavior } from "../router";
import { pickLinkBehavior } from "../router/router";

/** 返回目标:一个 href + 一句名字(图标外观时它是无障碍名,文字外观时它是可见文案)。 */
export interface PageBackNav extends RouterLinkBehavior {
  href: string;
  label: string;
  testId?: string;
}

/**
 * 返回控件的外观:`icon` = 28px 圆形图标按钮(文案只在 `aria-label` / `title`,缺省);
 * `text` = 尖角 + 可见文案的文字链(紧凑页头用,文案可见,不再写 `aria-label` / `title`,读屏不读两遍)。
 */
export type PageBackAppearance = "icon" | "text";

export interface PageBackLinkRenderArgs extends RouterLinkRenderBehavior {
  href: string;
  className: string;
  /** 落到 `aria-label`:图标外观没有可见文案时才有;文字外观为 undefined。 */
  ariaLabel?: string;
  /** 落到 `title`:图标外观靠原生提示补一句可见说明;文字外观为 undefined。 */
  title?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * 宿主用来接自己路由器的渲染函数(与 shell 的 `RenderNavLink`、enterprise 的
 * `EnterpriseLinkRenderer` 同一套路,公共参数见 `LinkRenderArgs`):不传就渲染 `RouterLink`
 * (`EasyRouterProvider` 注入的 Link,没挂时原生 `<a href>`),EasyUI 自己不依赖任何框架的 `Link`。
 */
export type PageBackLinkRenderer = (args: PageBackLinkRenderArgs) => ReactNode;

/**
 * 图标外观的类:28px 的圆形控件(= h1 的 28px 行高,标题行不因它长高;比 sm 控件档 24px 略大,是有意的),
 * 悬停浅底、焦点可见;触屏下 `easy-hit` 把命中区补到 44px。
 * 它排在 h1 左侧的同一行里,所以必须 `shrink-0` —— 标题再长也不许把它压扁。
 */
const ICON_LINK_CLASS =
  "easy-hit inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft outline-none transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";

/**
 * 文字外观的类:单独一行的「‹ 文案」,36px 行高(手指好按),`-ml-1 px-1` 让尖角与下方标题左缘对齐、焦点环不贴字;
 * 文案过长时截断,不把页头撑成多行。
 */
const TEXT_LINK_CLASS =
  "easy-hit -ml-1 inline-flex min-h-9 max-w-full min-w-0 items-center gap-0.5 rounded-[var(--radius-control)] px-1 text-body text-ink-soft outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";

function textChildren(label: string): ReactNode {
  return (
    <>
      <Icon glyph="chevronLeft" size={16} />
      <span className="truncate">{label}</span>
    </>
  );
}

function backArgs(back: PageBackNav, appearance: PageBackAppearance): PageBackLinkRenderArgs {
  const base = { ...pickLinkBehavior(back), href: back.href, testId: back.testId };
  if (appearance === "text") return { ...base, className: TEXT_LINK_CLASS, children: textChildren(back.label) };
  return { ...base, className: ICON_LINK_CLASS, ariaLabel: back.label, title: back.label, children: <Icon glyph="chevronLeft" size={16} /> };
}

/**
 * 返回控件。缺省 `icon`:紧挨 h1 左边的圆形图标按钮 —— 单独一条「← 返回 X」会在桌面页头顶上白占一行,
 * 所以文案改由 `aria-label` / `title` 承载。`text`:紧凑页头(手机外壳)单独一行的可见文字链。
 */
export function PageBackLink({
  back,
  renderLink,
  appearance = "icon",
}: {
  back: PageBackNav;
  renderLink?: PageBackLinkRenderer;
  appearance?: PageBackAppearance;
}) {
  const args = backArgs(back, appearance);
  if (renderLink) return <>{renderLink(args)}</>;
  return renderRouterLink(args);
}
