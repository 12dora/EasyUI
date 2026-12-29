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
    <Demo title="基础分页">
      <div className="flex flex-col gap-3">
        <Results page={state.page} pageSize={state.pageSize} />
        <ListPagination page={state.page} pageSize={state.pageSize} total={TOTAL} onChange={(page, pageSize) => setState({ page, pageSize })} testId="demo-list-pagination" />
      </div>
    </Demo>
  );
}

function VariantsDemo() {
  return (
    <Demo title="尺寸与单页">
      <StateGrid columns={2}>
        <Variant label="中号">
          <ListPagination page={2} pageSize={20} total={TOTAL} size="md" onChange={() => undefined} testId="demo-list-pagination-md" />
        </Variant>
        <Variant label="English">
          <ListPagination page={1} pageSize={50} total={TOTAL} locale="en" onChange={() => undefined} testId="demo-list-pagination-en" />
        </Variant>
        <Variant label="单页默认隐藏">
          <ListPagination page={1} pageSize={20} total={8} onChange={() => undefined} testId="demo-list-pagination-single" />
        </Variant>
        <Variant label="单页强制显示">
          <ListPagination page={1} pageSize={20} total={8} hideOnSinglePage={false} onChange={() => undefined} testId="demo-list-pagination-single-shown" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function OptionsDemo() {
  return (
    <Demo title="总数、跳页与禁用">
      <StateGrid columns={2}>
        <Variant label="总数与跳页">
          <ListPagination page={3} pageSize={20} total={TOTAL} showTotal showQuickJumper onChange={() => undefined} testId="demo-list-pagination-total" />
        </Variant>
        <Variant label="自定义总数">
          <ListPagination page={2} pageSize={20} total={TOTAL} showTotal={(count, range) => `${range[0]}–${range[1]} / ${count}`} showSizeChanger={false} onChange={() => undefined} testId="demo-list-pagination-total-fn" />
        </Variant>
        <Variant label="简洁模式">
          <ListPagination page={2} pageSize={20} total={TOTAL} simple onChange={() => undefined} testId="demo-list-pagination-simple" />
        </Variant>
        <Variant label="禁用">
          <ListPagination page={2} pageSize={20} total={TOTAL} disabled onChange={() => undefined} testId="demo-list-pagination-disabled" />
        </Variant>
        <Variant label="超紧凑">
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
