"use client";

import { ListPagination } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* ListPagination:非表格列表(卡片 / 搜索结果)的分页器,与表格分页器同一套页容量选择与文案。 */

const TOTAL = 137;

function Results({ page, pageSize }: { page: number; pageSize: number }) {
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(TOTAL, page * pageSize);
  return <p className="text-caption text-ink-faint">{`第 ${from}–${to} 条,共 ${TOTAL} 条`}</p>;
}

function PagedDemo() {
  const [state, setState] = useState({ page: 1, pageSize: 20 });
  return (
    <Demo title="受控分页" description="onChange(page, pageSize):翻页或改页容量(改页容量时页码由 antd 重算)。">
      <div className="flex flex-col gap-3">
        <Results page={state.page} pageSize={state.pageSize} />
        <ListPagination page={state.page} pageSize={state.pageSize} total={TOTAL} onChange={(page, pageSize) => setState({ page, pageSize })} testId="demo-list-pagination" />
      </div>
    </Demo>
  );
}

function VariantsDemo() {
  return (
    <Demo title="尺寸与单页" description="缺省紧凑(同表格分页器);md 为常规高度;一页放得下默认不渲染,hideOnSinglePage={false} 保留。">
      <StateGrid columns={2}>
        <Variant label="md">
          <ListPagination page={2} pageSize={20} total={TOTAL} size="md" onChange={() => undefined} testId="demo-list-pagination-md" />
        </Variant>
        <Variant label="en">
          <ListPagination page={1} pageSize={50} total={TOTAL} locale="en" onChange={() => undefined} testId="demo-list-pagination-en" />
        </Variant>
        <Variant label="单页(缺省隐藏)">
          <ListPagination page={1} pageSize={20} total={8} onChange={() => undefined} testId="demo-list-pagination-single" />
        </Variant>
        <Variant label="单页(hideOnSinglePage=false)">
          <ListPagination page={1} pageSize={20} total={8} hideOnSinglePage={false} onChange={() => undefined} testId="demo-list-pagination-single-shown" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function OptionsDemo() {
  return (
    <Demo title="总数、跳页、简洁与禁用" description="showTotal 显示「共 N 条」或自定义;showQuickJumper 跳页;simple 简洁模式;disabled 用于重新加载期间(整体不可聚焦);2xs 只加 easy-size-2xs 根类,高度同 small。">
      <StateGrid columns={2}>
        <Variant label="showTotal + showQuickJumper">
          <ListPagination page={3} pageSize={20} total={TOTAL} showTotal showQuickJumper onChange={() => undefined} testId="demo-list-pagination-total" />
        </Variant>
        <Variant label="showTotal 自定义">
          <ListPagination page={2} pageSize={20} total={TOTAL} showTotal={(count, range) => `${range[0]}–${range[1]} / ${count}`} showSizeChanger={false} onChange={() => undefined} testId="demo-list-pagination-total-fn" />
        </Variant>
        <Variant label="simple">
          <ListPagination page={2} pageSize={20} total={TOTAL} simple onChange={() => undefined} testId="demo-list-pagination-simple" />
        </Variant>
        <Variant label="disabled">
          <ListPagination page={2} pageSize={20} total={TOTAL} disabled onChange={() => undefined} testId="demo-list-pagination-disabled" />
        </Variant>
        <Variant label="2xs">
          <ListPagination page={2} pageSize={20} total={TOTAL} size="2xs" onChange={() => undefined} testId="demo-list-pagination-2xs" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function ListPaginationPage() {
  return (
    <div data-gallery-page="list-pagination" className="flex flex-col gap-8">
      <PagedDemo />
      <VariantsDemo />
      <OptionsDemo />
    </div>
  );
}
