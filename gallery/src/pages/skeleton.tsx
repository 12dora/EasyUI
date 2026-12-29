import { PendingLabel, Skeleton } from "@easy-enterprise/ui";
import { usePendingLabelRender } from "@easy-enterprise/ui/antd";
import { Select } from "antd";
import { useEffect, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* Skeleton 陈列页:三种形状;陈列时 delayMs=0 直接显示(真实页面保留默认 200ms 防闪)。 */

export default function SkeletonPage() {
  return (
    <div data-gallery-page="skeleton" className="flex flex-col gap-8">
      <Demo title="形状" description="默认延迟 200ms 才出现,快速加载不闪;定了宽 / 高的延迟期间先占住空间(不可见)。对读屏隐藏。">
        <StateGrid columns={3}>
          <Variant label="文字">
            <Skeleton delayMs={0} testId="skeleton-text" />
          </Variant>
          <Variant label="块">
            <Skeleton shape="rect" height={96} delayMs={0} />
          </Variant>
          <Variant label="圆(缺省 36 = 头像)">
            <Skeleton shape="circle" delayMs={0} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="与正文逐行对齐" description="文字条高 = 正文字号、条距 = 行高 − 字号:三行骨架与三行 text-body 等高,加载完不跳。">
        <StateGrid columns={2}>
          <Variant label="骨架">
            <Skeleton lines={3} delayMs={0} testId="skeleton-text-rhythm" />
          </Variant>
          <Variant label="终态 text-body">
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
      <Demo title="圆角" description="radius:control(缺省)/ surface(与卡片圆角一致)/ full(胶囊)。">
        <StateGrid columns={3}>
          <Variant label="control">
            <Skeleton shape="rect" height={64} delayMs={0} />
          </Variant>
          <Variant label="surface(卡片占位)">
            <Skeleton shape="rect" height={64} radius="surface" delayMs={0} testId="skeleton-radius-surface" />
          </Variant>
          <Variant label="full">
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
    <Demo title="PendingLabel" description="手里只有 id、名字异步取回时的行内占位。antd Select 用 usePendingLabelRender 接 labelRender(回纯文本「加载中」,读屏播报不露出 id)。">
      <StateGrid columns={3}>
        <Variant label="加载中">
          <PendingLabel testId="pending-label-loading" />
        </Variant>
        <Variant label="名字已到">
          <PendingLabel label="华东仓" testId="pending-label-ready" />
        </Variant>
        <Variant label="Select labelRender">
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
