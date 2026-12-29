import { Button, FilterBar, Input, Switch } from "@easy-enterprise/ui";
import { SavedFilterBar, useSavedFilters, type SavedFilter } from "@easy-enterprise/ui/primitives/saved-filters";
import { useCallback, useEffect, useState } from "react";

/* 已保存的搜索演示:独立一行(本地存储,含重命名,按账号 + 视图 scope)与并入动作行(模拟服务端:加载 / 失败 / 乐观回滚 / 条数上限)。 */

type Query = { keyword: string };

export function SavedFiltersRowDemo() {
  const [keyword, setKeyword] = useState("");
  const saved = useSavedFilters<Query>({ accountId: "demo-user", viewId: "gallery-filter-bar" });
  const active = saved.items.find((item) => item.query.keyword === keyword) ?? null;
  return (
    <div className="flex flex-col gap-3">
      <SavedFilterBar
        items={saved.items}
        activeId={active?.id}
        onApply={(item) => setKeyword(item.query.keyword)}
        onSave={(label) => saved.save(label, { keyword })}
        defaultSaveName={keyword}
        onRename={(item, label) => saved.rename(item.id, label)}
        onRemove={(item) => saved.remove(item.id)}
        onRestore={(item, index) => saved.restore(item, index)}
        visibleCount={3}
        scope={saved.scope}
        testId="saved-filters"
      />
      <FilterBar>
        <Input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="客户名称" aria-label="已保存演示关键字" width={160} />
      </FilterBar>
    </div>
  );
}

const SEED: SavedFilter<Query>[] = [
  { id: "s1", label: "本月待跟进", query: { keyword: "待跟进" } },
  { id: "s2", label: "华东区域重点客户季度经营分析", query: { keyword: "华东" } },
  { id: "s3", label: "我负责的", query: { keyword: "我" } },
  { id: "s4", label: "已逾期", query: { keyword: "逾期" } },
  { id: "s5", label: "大客户", query: { keyword: "大客户" } },
  { id: "s6", label: "新签约", query: { keyword: "新签" } },
];

const LATENCY_MS = 600;
/** 演示服务端的条数上限:超出时保存被拒绝,失败提示按原因给出。 */
const SAVED_LIMIT = 8;

class SavedLimitError extends Error {}
const wait = () => new Promise((resolve) => window.setTimeout(resolve, LATENCY_MS));

/** 模拟服务端:列表异步加载;`fail` 打开时加载与所有写操作都失败(看回滚与报错)。 */
function useFakeServer(fail: boolean) {
  const [items, setItems] = useState<readonly SavedFilter<Query>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    await wait();
    setLoading(false);
    if (fail) setError(true);
    else setItems((prev) => (prev.length ? prev : SEED));
  }, [fail]);
  useEffect(() => {
    void load();
  }, [load]);
  const write = async (update: (prev: readonly SavedFilter<Query>[]) => readonly SavedFilter<Query>[]) => {
    await wait();
    if (fail) throw new Error("服务端拒绝");
    setItems(update);
  };
  return { items, loading, error, load, write };
}

export function SavedFiltersInlineDemo() {
  const [keyword, setKeyword] = useState("");
  const [fail, setFail] = useState(false);
  const server = useFakeServer(fail);
  const active = server.items.find((item) => item.query.keyword === keyword) ?? null;
  const save = async (label: string) => {
    if (server.items.length >= SAVED_LIMIT) throw new SavedLimitError();
    const item = { id: `s-${Date.now().toString(36)}`, label, query: { keyword } };
    await server.write((prev) => [...prev, item]);
    return item;
  };
  return (
    <div className="flex flex-col gap-3">
      <Switch checked={fail} onChange={setFail} label="模拟服务端失败" testId="saved-filters-inline-fail" />
      <div className="flex flex-wrap items-center gap-2" data-test-id="saved-filters-inline-row">
        <Input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="客户名称" aria-label="行内演示关键字" width={160} />
        <Button>搜索</Button>
        <Button variant="outline" onClick={() => setKeyword("")}>重置</Button>
        <Button variant="ghost">搜索记录</Button>
        <SavedFilterBar
          placement="inline"
          items={server.items}
          loading={server.loading}
          error={server.error}
          onRetry={() => void server.load()}
          activeId={active?.id}
          onApply={(item) => setKeyword(item.query.keyword)}
          onSave={save}
          defaultSaveName={keyword}
          nameMaxLength={20}
          saveErrorMessage={(error) => (error instanceof SavedLimitError ? `最多保存 ${SAVED_LIMIT} 个搜索，请先删除不用的` : undefined)}
          onRemove={(item) => server.write((prev) => prev.filter((entry) => entry.id !== item.id))}
          onRestore={(item, index) => server.write((prev) => [...prev.slice(0, index), item, ...prev.slice(index)])}
          testId="saved-filters-inline"
        />
      </div>
    </div>
  );
}
