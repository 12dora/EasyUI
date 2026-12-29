"use client";

/** Path bar (Finder path bar / breadcrumb): every ancestor is a button that navigates; the last is the current folder. */
import { Fragment } from "react";

import { Icon } from "../icons/icon";
import type { FileBrowserCrumb } from "./types";

export interface FilePathBarProps {
  crumbs: readonly FileBrowserCrumb[];
  onNavigate: (path: string) => void;
  label: string;
  /** Locked panel: ancestors stay visible but do not navigate. */
  disabled?: boolean;
  testId?: string;
}

const CRUMB_CLASS =
  "easy-hit inline-flex max-w-48 items-center truncate rounded-[var(--radius-control)] px-1 text-body text-ink-soft " +
  "hover:bg-ink/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45 " +
  "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-soft";

export function FilePathBar({ crumbs, onNavigate, label, disabled, testId }: FilePathBarProps) {
  const last = crumbs.length - 1;
  return (
    <nav aria-label={label} className="min-w-0 flex-1 overflow-x-auto" data-test-id={testId}>
      <ol className="flex items-center gap-0.5 whitespace-nowrap">
        {crumbs.map((crumb, index) => (
          <Fragment key={crumb.path}>
            {index > 0 ? (
              <li aria-hidden="true" className="flex text-ink-faint">
                <Icon glyph="chevronRight" size={14} />
              </li>
            ) : null}
            <li className="flex min-w-0">
              {index === last ? (
                <span aria-current="location" className="truncate px-1 text-body font-medium text-ink" title={crumb.label}>
                  {crumb.label}
                </span>
              ) : (
                <button
                  type="button"
                  className={CRUMB_CLASS}
                  title={crumb.label}
                  disabled={disabled}
                  onClick={() => onNavigate(crumb.path)}
                  data-test-id={testId ? `${testId}-crumb-${index}` : undefined}
                >
                  {crumb.label}
                </button>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
