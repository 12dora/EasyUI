import { PendingLabel, Skeleton } from "@easy-enterprise/ui";
import { usePendingLabelRender } from "@easy-enterprise/ui/antd";
import { Select } from "antd";
import { useEffect, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* Skeleton 陈列页:三种形状;陈列时 delayMs=0 直接显示(真实页面保留默认 200ms 防闪)。 */

export default function SkeletonPage() {
  return (
    <div data-gallery-page="skeleton" className="flex flex-col gap-8">
      <Demo title="形状">
        <StateGrid columns={3}>
          <Variant label="文字">
            <Skeleton delayMs={0} testId="skeleton-text" />
          </Variant>
          <Variant label="矩形">
            <Skeleton shape="rect" height={96} delayMs={0} />
          </Variant>
          <Variant label="圆形">
            <Skeleton shape="circle" delayMs={0} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="正文等高对齐" description="骨架行高与正文一致，加载完成不跳动。">
        <StateGrid columns={2}>
          <Variant label="骨架">
            <Skeleton lines={3} delayMs={0} testId="skeleton-text-rhythm" />
          </Variant>
          <Variant label="加载后正文">
            <p className="text-body text-ink">
              合同 HT-2026-118 已提交审批。
              <br />
              华东区域本季度回款 1,284 万元。
              <br />
              数据截至 10:30。
            </p>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="圆角">
        <StateGrid columns={3}>
          <Variant label="控件圆角">
            <Skeleton shape="rect" height={64} delayMs={0} />
          </Variant>
          <Variant label="卡片圆角">
            <Skeleton shape="rect" height={64} radius="surface" delayMs={0} testId="skeleton-radius-surface" />
          </Variant>
          <Variant label="胶囊圆角">
            <Skeleton shape="rect" height={28} width={120} radius="full" delayMs={0} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="列表行占位">
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton shape="circle" width={32} delayMs={0} />
              <div className="flex-1">
                <Skeleton lines={2} delayMs={0} />
              </div>
            </div>
          ))}
        </div>
      </Demo>
      <PendingLabelDemo />
    </div>
  );
}

const NAMES = new Map([["c-42", "华东仓"], ["c-43", "华南仓"]]);

/* 名字异步到达:先闪烁占位,1.5s 后显示名字;绝不露出原始 id。 */
function PendingLabelDemo() {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [value, setValue] = useState("c-42");
  const labelRender = usePendingLabelRender({ resolve: (v) => names.get(String(v)) });
  useEffect(() => {
    const timer = window.setTimeout(() => setNames(NAMES), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <Demo title="文字占位" description="名称加载完成前显示占位。">
      <StateGrid columns={3}>
        <Variant label="加载中">
          <PendingLabel testId="pending-label-loading" />
        </Variant>
        <Variant label="已加载">
          <PendingLabel label="华东仓" testId="pending-label-ready" />
        </Variant>
        <Variant label="下拉选择占位">
          <Select
            className="w-full"
            data-test-id="pending-label-select"
            value={value}
            onChange={setValue}
            options={[...names].map(([id, name]) => ({ value: id, label: name }))}
            labelRender={labelRender}
          />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
