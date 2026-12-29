"use client";

import { EntityAvatar } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* EntityAvatar 陈列页:公司 / 项目 / 产品头像,按名称哈希取固定的 8 色(静态 --avatar-N 令牌,不随主色变化,与图表色系不共用)。 */

const SIZES = ["xs", "sm", "md", "lg"] as const;
const NAMES = ["示例科技有限公司", "华东项目", "Example Corp", "产品甲", "北方仓", "Globex", "Initech", "南方仓", "产品乙", "Acme"];

export default function EntityAvatarPage() {
  return (
    <div data-gallery-page="entity-avatar" className="flex flex-col gap-8">
      <Demo title="色板" description="8 个固定色,同名永远同色;切换主题 / 主色后颜色不变(深色模式有自己的一套)。">
        <div className="flex flex-wrap items-center gap-3">
          {NAMES.map((name) => (
            <Variant key={name} label={name}>
              <EntityAvatar name={name} />
            </Variant>
          ))}
        </div>
      </Demo>
      <Demo title="尺寸与形状" description="尺寸族与 UserAvatar 一致:32 / 36 / 40 / 56。">
        <div className="flex flex-wrap items-end gap-4">
          {SIZES.map((size) => (
            <Variant key={size} label={size}>
              <EntityAvatar name="示例科技" size={size} />
            </Variant>
          ))}
          <Variant label="circle">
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
