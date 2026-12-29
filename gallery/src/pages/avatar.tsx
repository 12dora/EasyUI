"use client";

import { UserAvatar } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

const SIZES = [
  { value: "2xs", label: "单字" },
  { value: "xs", label: "超小" },
  { value: "sm", label: "小号" },
  { value: "md", label: "中号" },
  { value: "lg", label: "大号" },
] as const;

// 内联 SVG 作为头像图片,陈列站不依赖外部网络。
const SAMPLE_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#cbd5e1"/><circle cx="20" cy="16" r="7" fill="#64748b"/><rect x="8" y="26" width="24" height="14" rx="7" fill="#64748b"/></svg>',
  );

export default function AvatarPage() {
  return (
    <div data-gallery-page="avatar" className="flex flex-col gap-8">
      <Demo title="尺寸">
        <div className="flex flex-wrap items-end gap-4">
          {SIZES.map(({ value, label }) => (
            <Variant key={value} label={label}>
              <UserAvatar name="王小明" size={value} />
            </Variant>
          ))}
        </div>
      </Demo>
      <Demo title="内容">
        <StateGrid columns={4}>
          <Variant label="中文姓名">
            <UserAvatar name="张三" />
          </Variant>
          <Variant label="英文姓名">
            <UserAvatar name="Alice Chen" />
          </Variant>
          <Variant label="图片">
            <UserAvatar name="王小明" avatarUrl={SAMPLE_AVATAR} size="md" />
          </Variant>
          <Variant label="超长姓名">
            <UserAvatar name="欧阳诸葛明远" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
