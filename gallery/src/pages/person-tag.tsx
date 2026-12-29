"use client";

import { PersonTag, PersonTagGroup, type PersonTagItem } from "@easy-enterprise/ui/primitives/person-tag";

import { Demo, StateGrid, Variant } from "../demo";

// 内联 SVG 作为头像图片,陈列站不依赖外部网络。
const SAMPLE_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#cbd5e1"/><circle cx="20" cy="16" r="7" fill="#64748b"/><rect x="8" y="26" width="24" height="14" rx="7" fill="#64748b"/></svg>',
  );

const REVIEWERS: readonly PersonTagItem[] = [
  { key: "p1", name: "张三", avatarUrl: SAMPLE_AVATAR, status: { label: "已通过", tone: "success" } },
  { key: "p2", name: "李四", status: { label: "待处理", tone: "warning" } },
  { key: "p3", name: "王小明", status: { label: "处理中", tone: "progress" } },
  { key: "p4", name: "赵六", status: { label: "已退回", tone: "danger" } },
  { key: "p5", name: "陈七", status: { label: "已转交", tone: "muted" } },
  { key: "p6", name: "Alice Chen" },
];

export default function PersonTagPage() {
  return (
    <div data-gallery-page="person-tag" className="flex flex-col gap-8">
      <Demo title="单人标签" testId="person-tag-single">
        <StateGrid columns={3}>
          <Variant label="文字头像">
            <PersonTag name="张三" testId="person-tag-plain" />
          </Variant>
          <Variant label="图片头像">
            <PersonTag name="王小明" avatarUrl={SAMPLE_AVATAR} testId="person-tag-avatar" />
          </Variant>
          <Variant label="英文姓名">
            <PersonTag name="Alice Chen" testId="person-tag-en" />
          </Variant>
        </StateGrid>
      </Demo>

      <Demo title="状态与长姓名" description="姓名过长时截断，悬停查看全名。" testId="person-tag-states">
        <StateGrid columns={3}>
          <Variant label="已通过">
            <PersonTag name="张三" status={{ label: "已通过", tone: "success" }} testId="person-tag-status-success" />
          </Variant>
          <Variant label="待处理">
            <PersonTag name="李四" status={{ label: "待处理", tone: "warning" }} testId="person-tag-status-warning" />
          </Variant>
          <Variant label="已退回">
            <PersonTag name="赵六" status={{ label: "已退回", tone: "danger" }} testId="person-tag-status-danger" />
          </Variant>
          <Variant label="处理中">
            <PersonTag name="王小明" status={{ label: "处理中", tone: "progress" }} testId="person-tag-status-progress" />
          </Variant>
          <Variant label="待指派">
            <PersonTag name="陈七" status={{ label: "待指派" }} testId="person-tag-status-muted" />
          </Variant>
          <Variant label="长姓名">
            <div className="w-44">
              <PersonTag
                name="欧阳诸葛明远（示例运维中心）"
                status={{ label: "待处理", tone: "warning" }}
                testId="person-tag-long-name"
              />
            </div>
          </Variant>
        </StateGrid>
      </Demo>

      <Demo title="多人标签组" description="人数较多时折叠，点按查看其余人员。" testId="person-tag-group">
        <StateGrid columns={2}>
          <Variant label="可展开">
            <PersonTagGroup people={REVIEWERS} max={3} overflow="popover" testId="person-tag-group-popover" />
          </Variant>
          <Variant label="只显示人数">
            <PersonTagGroup people={REVIEWERS} max={3} overflow="text" testId="person-tag-group-text" />
          </Variant>
          <Variant label="三人">
            <PersonTagGroup people={REVIEWERS.slice(0, 3)} max={3} testId="person-tag-group-unfolded" />
          </Variant>
          <Variant label="四人">
            <PersonTagGroup people={REVIEWERS.slice(0, 4)} max={3} testId="person-tag-group-plus-one" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
