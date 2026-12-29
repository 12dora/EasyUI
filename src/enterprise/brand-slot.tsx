"use client";

import type { ReactNode } from "react";

import { renderRouterLink } from "../router";
import { useEnterpriseFavicon } from "./use-enterprise-favicon";

export interface EnterpriseBrandSlotRenderLinkArgs {
  href: string;
  className: string;
  children: ReactNode;
  testId?: string;
}

export interface EnterpriseBrandSlotProps {
  href: string;
  title: string;
  /**
   * 手机(< md)顶栏上显示的短名(如「示例 CRM」之于「示例制造业客户管理」)。缺省或与 title 相同时
   * 手机也显示 title。全名始终留给读屏(手机上为 sr-only),链接的可访问名称不变。
   */
  shortTitle?: string | null;
  subtitle?: string | null;
  /** Data URL or public asset path. The `<img>` is omitted entirely when empty. */
  logoSrc?: string | null;
  testId?: string;
  /** 单个链接的渲染覆盖;缺省 `RouterLink`(EasyRouterProvider 的 Link,没挂时原生 `<a>`)。 */
  renderLink?: (args: EnterpriseBrandSlotRenderLinkArgs) => ReactNode;
}

// 手机 logo→标题 8px(md 起 12px):390 宽顶栏里给短品牌名(如「示例 CRM」)多留 4px,免得被截断。
const BRAND_LINK_CLASS = "flex min-w-0 items-center gap-2 transition-opacity hover:opacity-80 md:gap-3";

/**
 * Top-left brand slot shared by every host topbar (public and authenticated).
 *
 * The logo is decorative: the product name is already the link's visible text,
 * so `alt=""` + `aria-hidden` keeps the accessible name from being announced
 * twice. Title and subtitle come from the general settings (see
 * `resolveEnterpriseBrand`), which is why both are plain strings here — this
 * component never fetches anything.
 *
 * The same logo is also the browser-tab favicon (`useEnterpriseFavicon`), so every host
 * that renders this slot gets a favicon matching its topbar without any host code.
 */
export function EnterpriseBrandSlot({ href, title, shortTitle, subtitle, logoSrc, testId, renderLink }: EnterpriseBrandSlotProps) {
  useEnterpriseFavicon(logoSrc);
  const children = (
    <>
      {logoSrc ? (
        /* 包内不依赖 next/image:宿主 logo 可能是 data: URL,尺寸也已由 class 固定。 */
        <img
          src={logoSrc}
          alt=""
          aria-hidden="true"
          width={52}
          height={32}
          decoding="async"
          className="h-8 w-auto shrink-0 object-contain"
          data-test-id={testId ? `${testId}-logo` : undefined}
        />
      ) : null}
      <div className="min-w-0">
        <BrandTitle title={title} shortTitle={shortTitle} testId={testId} />
        {subtitle ? (
          /* The link's accessible name is the product name alone; the subtitle is
             a visible qualifier, not part of "where does this link go".
             手机(< md)上只留 logo + 标题,副标题让位给右侧动作;
             桌面在 200px 侧栏头部(48px 行高)里,长副标题必须截断,不能换行撑破这一行。 */
          <p
            className="hidden truncate text-caption leading-4 text-ink-faint md:block"
            aria-hidden="true"
            data-test-id={testId ? `${testId}-subtitle` : undefined}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
    </>
  );
  if (renderLink) return <>{renderLink({ href, className: BRAND_LINK_CLASS, children, testId })}</>;
  return renderRouterLink({ href, className: BRAND_LINK_CLASS, children, testId });
}

const TITLE_CLASS = "truncate text-section-title font-semibold leading-5 text-ink";

/** 标题行:有不同的短名时,手机显示短名、全名 sr-only;md 起显示全名。 */
function BrandTitle({ title, shortTitle, testId }: { title: string; shortTitle?: string | null; testId?: string }) {
  const short = shortTitle?.trim();
  const titleTestId = testId ? `${testId}-title` : undefined;
  if (!short || short === title) return <div className={TITLE_CLASS} data-test-id={titleTestId}>{title}</div>;
  return (
    <div className={TITLE_CLASS}>
      <span className="sr-only md:not-sr-only" data-test-id={titleTestId}>{title}</span>
      <span className="md:hidden" aria-hidden="true" data-test-id={testId ? `${testId}-short-title` : undefined}>{short}</span>
    </div>
  );
}
