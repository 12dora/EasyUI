"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

interface Scope {
  /** 正在编辑的那一格的键;没有为 null。 */
  active: string | null;
  /** 正在编辑的那一格保存进行中:别的格此时不能打开。 */
  locked: boolean;
  setActive: (next: string | null | ((current: string | null) => string | null)) => void;
  setLocked: (locked: boolean) => void;
}

const InlineEditContext = createContext<Scope | null>(null);

/**
 * 一个界面(详情清单、一张只读表……)里的就地编辑范围:同一时间只有一格在编辑。
 * 打开另一格即关闭上一格,上一格没保存的输入直接放弃(同点它的「取消」);上一格保存进行中时别的格打不开。
 * 这样界面里任何时候至多一个就地编辑器(`InlineEditCell` 或宿主自己的单字段编辑器),Esc 层也只属于它。
 * 范围可以嵌套:格子只认最近的那个范围。
 */
export function InlineEditScope({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const scope = useMemo<Scope>(() => ({ active, locked, setActive, setLocked }), [active, locked]);
  return <InlineEditContext.Provider value={scope}>{children}</InlineEditContext.Provider>;
}

export interface InlineEdit {
  editing: boolean;
  /** 另一格编辑中且保存进行中:这一格的「修改」入口应置为不可用。 */
  blocked: boolean;
  /** 同一范围里另一格正在编辑(不论是否保存中)。不在范围里时恒为 false。 */
  othersEditing: boolean;
  open: () => void;
  close: () => void;
}

/**
 * 一格的编辑状态。在 `InlineEditScope` 里与同范围的其他格互斥(`key` 在范围内唯一);不在范围里时就是这一格自己的开关。
 * `busy` = 这一格保存进行中(锁住范围,别的格打不开)。
 */
export function useInlineEdit(key: string, busy = false): InlineEdit {
  const scope = useContext(InlineEditContext);
  const [local, setLocal] = useState(false);
  const editing = scope ? scope.active === key : local;
  const setActive = scope?.setActive;
  const setLocked = scope?.setLocked;
  const locking = editing && busy;
  useEffect(() => {
    if (!setLocked || !locking) return undefined;
    setLocked(true);
    return () => setLocked(false);
  }, [setLocked, locking]);
  const blocked = Boolean(scope?.locked) && !editing;
  const othersEditing = Boolean(scope && scope.active !== null && !editing);
  const open = useCallback(() => {
    if (blocked) return;
    if (setActive) setActive(key);
    else setLocal(true);
  }, [blocked, setActive, key]);
  const close = useCallback(() => {
    if (setActive) setActive((current) => (current === key ? null : current));
    else setLocal(false);
  }, [setActive, key]);
  // 卸载时(行被移出列表、翻页)让出范围:不然范围里一直记着一格不存在的编辑。
  useEffect(() => {
    if (!setActive) return undefined;
    return () => setActive((current) => (current === key ? null : current));
  }, [setActive, key]);
  return { editing, blocked, othersEditing, open, close };
}
