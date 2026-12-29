"use client";

import { EntityAvatar } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* EntityAvatar 陈列页:公司 / 项目 / 产品头像,按名称哈希取固定的 8 色(静态 --avatar-N 令牌,不随主色变化,与图表色系不共用)。 */

const SIZES: ReadonlyArray<{ key: "xs" | "sm" | "md" | "lg"; label: string }> = [
  { key: "xs", label: "超小" },
  { key: "sm", label: "小号" },
  { key: "md", label: "中号" },
  { key: "lg", label: "大号" },
];
const NAMES = ["示例科技有限公司", "华东项目", "Example Corp", "产品甲", "北方仓", "Globex", "Initech", "南方仓", "产品乙", "Acme"];

export default function EntityAvatarPage() {
  return (
    <div data-gallery-page="entity-avatar" className="flex flex-col gap-8">
      <Demo title="色板" description="按名称分配固定色，不随主题色变化。">
        <div className="flex flex-wrap items-center gap-3">
          {NAMES.map((name) => (
            <Variant key={name} label={name}>
              <EntityAvatar name={name} />
            </Variant>
          ))}
        </div>
      </Demo>
      <Demo title="尺寸与形状">
        <div className="flex flex-wrap items-end gap-4">
          {SIZES.map(({ key, label }) => (
            <Variant key={key} label={label}>
              <EntityAvatar name="示例科技" size={key} />
            </Variant>
          ))}
          <Variant label="圆形">
            <EntityAvatar name="示例科技" shape="circle" size="md" />
          </Variant>
        </div>
      </Demo>
      <Demo title="图片">
        <StateGrid columns={2}>
          <Variant label="加载失败退回文字">
            <EntityAvatar name="华东项目" src="data:image/png;base64,invalid" size="md" testId="entity-avatar-broken" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
