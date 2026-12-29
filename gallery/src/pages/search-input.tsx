import { Button, FilterBar, SearchInput, Select } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* SearchInput 陈列页:停止输入 300ms 后生效、回车 / 搜索按钮立即生效、清除、筛选栏内 sm 档、外部改值同步。
   每个演示下方的「已生效」行就是宿主收到的 onChange 值(接表格时即 table.query.q)。 */

function Applied({ value, count, testId }: { value: string; count: number; testId: string }) {
  return (
    <p className="text-caption text-ink-faint" data-test-id={testId}>
      已生效：<span className="text-ink">{value === "" ? "（空）" : value}</span>（第 {count} 次）
    </p>
  );
}

/** 受控演示:value / onChange 接本地 state,模拟 table.query.q 与 table.setSearch。 */
function useApplied(initial = "") {
  const [value, setValue] = useState(initial);
  const [count, setCount] = useState(0);
  const onChange = (next: string) => {
    setValue(next);
    setCount((n) => n + 1);
  };
  return { value, count, onChange, setValue };
}

function DebounceDemo() {
  const applied = useApplied();
  return (
    <Demo title="停止输入后生效" description="连续输入时不触发；停顿 300ms 后报出一次。输入法组字期间不计时，组字中的回车不提交。" testId="search-input-debounce">
      <div className="flex flex-col gap-2">
        <SearchInput value={applied.value} onChange={applied.onChange} placeholder="考试名称" testId="search-debounce" />
        <Applied value={applied.value} count={applied.count} testId="search-debounce-applied" />
      </div>
    </Demo>
  );
}

function FlushDemo() {
  const applied = useApplied();
  return (
    <Demo title="回车与搜索按钮立即生效" description="debounceMs 设为 2000，便于观察：回车或点放大镜不等计时。" testId="search-input-flush">
      <div className="flex flex-col gap-2">
        <SearchInput value={applied.value} onChange={applied.onChange} debounceMs={2000} placeholder="客户名称" testId="search-flush" />
        <Applied value={applied.value} count={applied.count} testId="search-flush-applied" />
      </div>
    </Demo>
  );
}

function ClearDemo() {
  const applied = useApplied("期末考试");
  return (
    <Demo title="清除" description="有内容时才出现 ×；点击后立即以空值生效，焦点回到输入框。" testId="search-input-clear">
      <div className="flex flex-col gap-2">
        <SearchInput value={applied.value} onChange={applied.onChange} placeholder="考试名称" testId="search-clear" />
        <Applied value={applied.value} count={applied.count} testId="search-clear-applied" />
      </div>
    </Demo>
  );
}

function FilterBarDemo() {
  const applied = useApplied();
  const [status, setStatus] = useState("");
  const chips = applied.value ? [{ key: "q", label: `关键字：${applied.value}`, onClear: () => applied.onChange("") }] : [];
  return (
    <Demo title="筛选栏内" description="跟随 FilterBar 的 sm 档（24px），与下拉同高；条件胶囊的 × 清掉关键字时输入框同步清空。" testId="search-input-filter-bar">
      <FilterBar chips={chips} onClearAll={() => applied.onChange("")} testId="search-filter-bar">
        <SearchInput value={applied.value} onChange={applied.onChange} placeholder="客户名称" testId="search-in-bar" />
        <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="状态" width="auto">
          <option value="">全部状态</option>
          <option value="pending">待审批</option>
          <option value="approved">已通过</option>
        </Select>
      </FilterBar>
    </Demo>
  );
}

function ExternalDemo() {
  const applied = useApplied("华东");
  return (
    <Demo title="外部改值同步" description="模拟从 URL 恢复或「清除筛选」：受控 value 变化时输入框草稿随之更新。" testId="search-input-external">
      <div className="flex flex-col gap-2">
        <SearchInput value={applied.value} onChange={applied.onChange} placeholder="区域" testId="search-external" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => applied.setValue("华南")} testId="search-external-restore">
            恢复为「华南」
          </Button>
          <Button size="sm" variant="ghost" onClick={() => applied.setValue("")} testId="search-external-reset">
            清除筛选
          </Button>
        </div>
        <Applied value={applied.value} count={applied.count} testId="search-external-applied" />
      </div>
    </Demo>
  );
}

export default function SearchInputPage() {
  return (
    <div data-gallery-page="search-input" className="flex flex-col gap-8">
      <DebounceDemo />
      <FlushDemo />
      <ClearDemo />
      <FilterBarDemo />
      <ExternalDemo />
      <Demo title="变体">
        <StateGrid columns={3}>
          <Variant label="无搜索按钮">
            <SearchInput defaultValue="张三" submitButton={false} placeholder="姓名" />
          </Variant>
          <Variant label="禁用">
            <SearchInput defaultValue="alice" disabled placeholder="账号" />
          </Variant>
          <Variant label="English · lg · 占满">
            <SearchInput locale="en" size="lg" width="full" placeholder="Customer" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
