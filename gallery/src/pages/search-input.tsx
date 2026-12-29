import { Button, FilterBar, SearchInput, Select } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* SearchInput 陈列页:停止输入 300ms 后生效、回车 / 搜索按钮立即生效、清除、筛选栏内 sm 档、外部改值同步。
   每个演示下方的「已生效」行就是宿主收到的 onChange 值(接表格时即 table.query.q)。 */

function DebounceDemo() {
  const [value, setValue] = useState("");
  return (
    <Demo title="自动搜索" description="停止输入后自动搜索。" testId="search-input-debounce">
      <SearchInput value={value} onChange={setValue} placeholder="考试名称" testId="search-debounce" />
    </Demo>
  );
}

function FlushDemo() {
  const [value, setValue] = useState("");
  return (
    <Demo title="立即搜索" description="按回车或点击搜索图标立即搜索。" testId="search-input-flush">
      <SearchInput value={value} onChange={setValue} debounceMs={2000} placeholder="客户名称" testId="search-flush" />
    </Demo>
  );
}

function ClearDemo() {
  const [value, setValue] = useState("期末考试");
  return (
    <Demo title="一键清除" testId="search-input-clear">
      <SearchInput value={value} onChange={setValue} placeholder="考试名称" testId="search-clear" />
    </Demo>
  );
}

function FilterBarDemo() {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState("");
  const chips = value ? [{ key: "q", label: `关键字：${value}`, onClear: () => setValue("") }] : [];
  return (
    <Demo title="筛选栏内" description="可放入筛选栏，随条件一并清除。" testId="search-input-filter-bar">
      <FilterBar chips={chips} onClearAll={() => setValue("")} testId="search-filter-bar">
        <SearchInput value={value} onChange={setValue} placeholder="客户名称" testId="search-in-bar" />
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
  const [value, setValue] = useState("华东");
  return (
    <Demo title="外部同步" testId="search-input-external">
      <div className="flex flex-col gap-2">
        <SearchInput value={value} onChange={setValue} placeholder="区域" testId="search-external" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setValue("华南")} testId="search-external-restore">
            恢复为「华南」
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setValue("")} testId="search-external-reset">
            清除筛选
          </Button>
        </div>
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
          <Variant label="English">
            <SearchInput locale="en" size="lg" width="full" placeholder="Customer" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
