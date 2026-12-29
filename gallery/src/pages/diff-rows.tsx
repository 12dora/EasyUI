"use client";

import { useState } from "react";
import { Checkbox, DiffRows, type DiffRow } from "@easy-enterprise/ui";

import { Demo } from "../demo";

/* DiffRows 陈列页:审批 / 规则改动的字段对照;手机上原值、新值叠在字段名下。 */

const ROWS: DiffRow[] = [
  { key: "owner", label: "负责人", before: "张三", after: "王小明" },
  { key: "region", label: "区域", before: "华东", after: "华东" },
  { key: "limit", label: "信用额度", before: "¥200,000.00", after: "¥350,000.00" },
  { key: "note", label: "备注", before: null, after: "季度复核后调整" },
  { key: "contact", label: "联系人", before: "alice", after: "" },
];

export default function DiffRowsPage() {
  const [hide, setHide] = useState(false);
  return (
    <div data-gallery-page="diff-rows" className="flex flex-col gap-8">
      <Demo title="变更对照" description="原值删除线弱化,新值加粗;空值「—」。">
        <div className="flex flex-col gap-3">
          <Checkbox label="隐藏未变更" checked={hide} onChange={(event) => setHide(event.target.checked)} />
          <DiffRows rows={ROWS} hideUnchanged={hide} testId="diff-rows-demo" />
        </div>
      </Demo>
      <Demo title="手机宽度(390)" description="窄工作区:字段名单独一行,原值、新值叠在下面。">
        <div className="easy-workspace w-full max-w-[390px] rounded-lg border border-hairline p-3" data-test-id="diff-rows-phone">
          <DiffRows rows={ROWS} hideUnchanged testId="diff-rows-phone-demo" />
        </div>
      </Demo>
    </div>
  );
}
