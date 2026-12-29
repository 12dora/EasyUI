"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";

import { Dialog } from "../primitives/dialog";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { formatHotkey, GLOBAL_SCOPE, PAGE_SCOPE } from "./hotkey-format";
import { HotkeyRegistryContext, type HotkeyEntry, type HotkeyRegistry } from "./hotkey-registry";
import { HOTKEY_LABEL_CATALOG, type HotkeyLabels } from "./hotkeys-labels";
import { useHotkey } from "./use-hotkey";

export interface HotkeyProviderProps {
  readonly children?: ReactNode;
  /** 内置「?」打开快捷键帮助;缺省 true。 */
  readonly helpDialog?: boolean;
  /** 自定义作用域分组的显示名(`page` / `global` 走文案目录)。 */
  readonly scopeLabels?: Readonly<Record<string, string>>;
  readonly labels?: Partial<HotkeyLabels>;
  readonly locale?: UiLocale;
  readonly testId?: string;
}

/** 快捷键注册表 + 「?」帮助对话框(按作用域分组列出当前生效的快捷键)。 */
export function HotkeyProvider({ children, helpDialog = true, scopeLabels, labels, locale, testId }: HotkeyProviderProps) {
  const [entries, setEntries] = useState<readonly HotkeyEntry[]>([]);
  const register = useCallback((entry: HotkeyEntry) => {
    setEntries((list) => [...list.filter((item) => item.id !== entry.id), entry]);
    return () => setEntries((list) => list.filter((item) => item.id !== entry.id));
  }, []);
  const registry = useMemo<HotkeyRegistry>(() => ({ register }), [register]);
  return (
    <HotkeyRegistryContext.Provider value={registry}>
      {children}
      {helpDialog ? <HotkeyHelp entries={entries} scopeLabels={scopeLabels} labels={labels} locale={locale} testId={testId} /> : null}
    </HotkeyRegistryContext.Provider>
  );
}

interface HotkeyHelpProps {
  readonly entries: readonly HotkeyEntry[];
  readonly scopeLabels?: Readonly<Record<string, string>>;
  readonly labels?: Partial<HotkeyLabels>;
  readonly locale?: UiLocale;
  readonly testId?: string;
}

function groupByScope(entries: readonly HotkeyEntry[]): Array<[string, HotkeyEntry[]]> {
  const groups = new Map<string, HotkeyEntry[]>();
  for (const entry of entries) groups.set(entry.scope, [...(groups.get(entry.scope) ?? []), entry]);
  return [...groups.entries()];
}

function HotkeyHelp({ entries, scopeLabels, labels, locale, testId }: HotkeyHelpProps) {
  const [open, setOpen] = useState(false);
  const text = useDefaultLabels(HOTKEY_LABEL_CATALOG, labels, locale);
  useHotkey("?", () => setOpen(true), { description: text.openHelp, scope: GLOBAL_SCOPE });
  const scopeName = (scope: string) =>
    scopeLabels?.[scope] ?? (scope === PAGE_SCOPE ? text.scopePage : scope === GLOBAL_SCOPE ? text.scopeGlobal : scope);
  const groups = groupByScope(entries);
  const rowIds = rowTestIdParts(entries);
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title={text.title} size="sm" locale={locale} testId={testId ? `${testId}-dialog` : undefined}>
      {groups.length === 0 ? <p className="text-body text-ink-faint">{text.empty}</p> : null}
      {groups.map(([scope, items]) => (
        <section key={scope} className="flex flex-col gap-2" data-test-id={testId ? `${testId}-group-${scope}` : undefined}>
          <h3 className="text-caption font-semibold text-ink-faint">{scopeName(scope)}</h3>
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => (
              <HotkeyRow key={item.id} entry={item} testId={testId ? `${testId}-item-${rowIds.get(item.id)}` : undefined} />
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}

/** testId 片段:`"mod+s, ctrl+k"` → `mod-s-ctrl-k`,`"?"` → `question`。 */
function hotkeyTestIdPart(keys: string): string {
  return keys.toLowerCase().replace(/\?/g, "question").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * 每条注册一个唯一的 testId 片段:先用按键片段;同片段(同键不同作用域、`mod+s` / `mod-s` 净化后相同)再加作用域,仍重复则加序号。
 */
function rowTestIdParts(entries: readonly HotkeyEntry[]): Map<string, string> {
  const used = new Set<string>();
  const parts = new Map<string, string>();
  for (const entry of entries) {
    const keyPart = hotkeyTestIdPart(entry.keys);
    let part = used.has(keyPart) ? `${keyPart}-${hotkeyTestIdPart(entry.scope)}` : keyPart;
    for (let n = 2; used.has(part); n += 1) part = `${keyPart}-${hotkeyTestIdPart(entry.scope)}-${n}`;
    used.add(part);
    parts.set(entry.id, part);
  }
  return parts;
}

function HotkeyRow({ entry, testId }: { entry: HotkeyEntry; testId?: string }) {
  return (
    <li className="flex items-center justify-between gap-4 text-body" data-test-id={testId}>
      <span className="min-w-0 text-ink">{entry.description}</span>
      <HotkeyKeys keys={entry.keys} />
    </li>
  );
}

/** 按平台格式化显示一组快捷键(`mod` → ⌘ / Ctrl)。 */
export function HotkeyKeys({ keys, testId }: { keys: string; testId?: string }) {
  const combos = formatHotkey(keys);
  return (
    <span className="flex shrink-0 items-center gap-2" data-test-id={testId}>
      {combos.map((parts, index) => (
        <span key={index} className="flex items-center gap-0.5">
          {parts.map((part, partIndex) => (
            <kbd key={partIndex} className="rounded border border-hairline bg-paper-subtle px-1.5 text-caption text-ink-soft">
              {part}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}
