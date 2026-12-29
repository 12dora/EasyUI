import { Card, CardBody, DENSITY_CSS_VAR, DENSITY_SCALE, TYPE_SCALE as TYPE_TOKENS } from "@easy-enterprise/ui";
import { DURATION, DURATION_CSS_VAR, MOTION } from "@easy-enterprise/ui/motion";
import { useEffect, useState } from "react";

import { Demo, StateGrid } from "../demo";

/* 设计令牌一览:颜色、字号档、阴影、圆角、间距、动效。数值实时读自 theme.css,改令牌即可在此核对。 */

interface ColorToken {
  name: string;
  usage: string;
}

const COLOR_GROUPS: ReadonlyArray<{ title: string; tokens: readonly ColorToken[] }> = [
  {
    title: "表面与文字",
    tokens: [
      { name: "paper", usage: "主背景" },
      { name: "paper-deep", usage: "次背景 / 表头" },
      { name: "paper-soft", usage: "卡片表面" },
      { name: "ink", usage: "主文字" },
      { name: "ink-soft", usage: "次文字" },
      { name: "ink-faint", usage: "辅助文字" },
      { name: "hairline", usage: "分隔线" },
      { name: "hairline-strong", usage: "强分隔线" },
      { name: "hairline-soft", usage: "弱分隔线" },
    ],
  },
  {
    title: "强调色",
    tokens: [
      { name: "amber", usage: "主操作(蓝)" },
      { name: "amber-soft", usage: "主操作浅底" },
      { name: "signal", usage: "危险填充" },
      { name: "signal-ink", usage: "错误文字" },
      { name: "bond", usage: "次强调" },
      { name: "evergreen", usage: "成功填充" },
      { name: "evergreen-ink", usage: "成功文字" },
      { name: "plum", usage: "品红填充" },
      { name: "plum-ink", usage: "品红文字" },
    ],
  },
  {
    title: "状态色",
    tokens: [
      { name: "status-draft", usage: "草稿" },
      { name: "status-pending", usage: "待处理" },
      { name: "status-pending-ink", usage: "警告文字" },
      { name: "status-active", usage: "生效" },
      { name: "status-stop", usage: "停用" },
      { name: "status-archive", usage: "归档" },
    ],
  },
];

// 类名必须是字面量,Tailwind 才扫描得到。
type TypeKey = keyof typeof TYPE_TOKENS;

/* 正文 14/22、字段标签 13/20 medium、说明 12/18;卡片 / 区块 / 对话框标题同为 16/24。 */
const TYPE_SCALE: ReadonlyArray<{ token: string; key: TypeKey; className: string; sample: string }> = [
  { token: "page-title", key: "pageTitle", className: "text-page-title font-semibold", sample: "客户管理" },
  { token: "stat", key: "stat", className: "text-stat font-semibold tabular-nums", sample: "1,284" },
  { token: "section-title", key: "sectionTitle", className: "text-section-title font-semibold", sample: "本月回款 · 新建合同(对话框标题)" },
  { token: "card-title", key: "cardTitle", className: "text-card-title font-semibold", sample: "待审批" },
  { token: "body-plus", key: "bodyPlus", className: "text-body-plus", sample: "合同金额按签约日折算" },
  { token: "prose", key: "prose", className: "text-prose", sample: "公告与帮助的长段落阅读" },
  { token: "body", key: "body", className: "text-body", sample: "数据截至 10:30,表格与表单控件同字号" },
  { token: "label", key: "label", className: "text-label text-ink-soft", sample: "客户名称(字段标签,自带 500 字重)" },
  { token: "caption", key: "caption", className: "text-caption text-ink-faint", sample: "更新于 3 分钟前" },
];

const SHADOWS: ReadonlyArray<{ token: string; className: string }> = [
  { token: "shadow-card", className: "shadow-card" },
  { token: "shadow-raised", className: "shadow-raised" },
  { token: "shadow-overlay", className: "shadow-overlay" },
];

const RADII: ReadonlyArray<{ token: string; className: string }> = [
  { token: "radius-control", className: "rounded-[var(--radius-control,2px)]" },
  { token: "radius-surface", className: "rounded-[var(--radius-surface,0.5rem)]" },
];

const SPACING: ReadonlyArray<{ step: number; className: string }> = [
  { step: 1, className: "w-1" },
  { step: 2, className: "w-2" },
  { step: 3, className: "w-3" },
  { step: 4, className: "w-4" },
  { step: 5, className: "w-5" },
  { step: 6, className: "w-6" },
  { step: 8, className: "w-8" },
];

/** 读取 :root 上某个自定义属性的计算值(首帧为空,挂载后填上)。 */
function useCssVar(name: string): string {
  const [value, setValue] = useState("");
  useEffect(() => {
    setValue(getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim());
  }, [name]);
  return value;
}

function ColorSwatch({ token }: { token: ColorToken }) {
  const value = useCssVar(token.name);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        className="size-8 shrink-0 rounded-[var(--radius-control,2px)] border border-hairline"
        style={{ background: `rgb(var(--${token.name}))` }}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <div className="truncate font-mono text-caption text-ink">--{token.name}</div>
        <div className="truncate text-caption text-ink-faint">
          {token.usage}
          {value ? ` · ${value}` : ""}
        </div>
      </div>
    </div>
  );
}

function ColorSection() {
  return (
    <Demo title="颜色" description="填充用基础色,承载文字时用对应的 -ink 色。">
      <div className="flex flex-col gap-6">
        {COLOR_GROUPS.map((group) => (
          <div key={group.title} className="flex flex-col gap-3">
            <div className="text-card-title font-semibold text-ink">{group.title}</div>
            <StateGrid columns={3}>
              {group.tokens.map((token) => (
                <ColorSwatch key={token.name} token={token} />
              ))}
            </StateGrid>
          </div>
        ))}
      </div>
    </Demo>
  );
}

function TypeScaleSection() {
  return (
    <Demo title="字号档" description="只用字号档类名,行高随档位固定。">
      <Card flush>
        <CardBody flush>
          <div className="flex flex-col divide-y divide-hairline">
            {TYPE_SCALE.map((row) => (
              <div key={row.token} className="flex min-w-0 flex-col gap-1 px-4 py-3 ws-sm:flex-row ws-sm:items-baseline ws-sm:gap-6">
                <code className="w-32 shrink-0 font-mono text-caption text-ink-faint">text-{row.token}</code>
                <span className="w-16 shrink-0 text-caption text-ink-faint tabular-nums">
                  {TYPE_TOKENS[row.key].size} / {TYPE_TOKENS[row.key].lineHeight}
                </span>
                <span className={`min-w-0 truncate text-ink ${row.className}`}>{row.sample}</span>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </Demo>
  );
}

const DENSITY_USAGE: Record<keyof typeof DENSITY_CSS_VAR, string> = {
  fieldGap: "标签 → 控件",
  gapMd: "字段行距 = 列缝",
  gapSm: "组内紧挨的行",
  gapLg: "卡片之间 / 卡片列缝 / 模板区域之间",
  sectionGap: "分区之间",
  cardPad: "卡片(md)/ 指标卡内边距",
  cardHeaderPb: "卡片标题带下距",
  listRowPy: "列表行上下内边距",
  descRowGap: "描述列表行缝",
  descColGap: "描述列表列缝",
  pageHeaderPb: "页头下距",
  pageHeaderFactsMt: "页头关键事实行上距",
  shellPb: "主区底部留白(≥ md)",
  shellPx: "主区左右留白(md)",
  shellPxXl: "主区左右留白(xl)",
  dialogPx: "对话框 / 抽屉左右留白",
  dialogPy: "对话框 / 抽屉正文上下留白",
};

const DENSITY_ROWS = (Object.keys(DENSITY_CSS_VAR) as Array<keyof typeof DENSITY_CSS_VAR>).map((key) => ({ key, token: DENSITY_CSS_VAR[key], usage: DENSITY_USAGE[key] }));

/** 「外观 → 行距」三档的取值(DENSITY_SCALE 与 theme.css 逐项相等);缺省紧凑档(4 / 4)。 */
function DensitySection() {
  return (
    <Demo title="行距档" description="缺省紧凑:标签→控件 4px、字段行距与列缝 4px、卡片内边距 8px;适中:4 / 8 / 12;宽松:8 / 16 / 16。用户在「外观」里切换,组件不传 prop。">
      <Card flush>
        <CardBody flush>
          <dl className="grid grid-cols-[auto_auto_auto_auto_1fr] gap-x-6 gap-y-2 px-4 py-3 text-body">
            <dt className="text-caption text-ink-faint">令牌</dt>
            <dd className="text-caption text-ink-faint">紧凑(缺省)</dd>
            <dd className="text-caption text-ink-faint">适中</dd>
            <dd className="text-caption text-ink-faint">宽松</dd>
            <dd className="text-caption text-ink-faint">用途</dd>
            {DENSITY_ROWS.map((row) => (
              <div key={row.key} className="contents">
                <dt className="font-mono text-caption text-ink">{row.token}</dt>
                <dd className="tabular-nums text-ink">{DENSITY_SCALE.compact[row.key]}px</dd>
                <dd className="tabular-nums text-ink">{DENSITY_SCALE.cozy[row.key]}px</dd>
                <dd className="tabular-nums text-ink">{DENSITY_SCALE.comfortable[row.key]}px</dd>
                <dd className="text-ink-soft">{row.usage}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
    </Demo>
  );
}

function SurfaceSection() {
  return (
    <Demo title="阴影与圆角">
      <StateGrid columns={4}>
        {SHADOWS.map((shadow) => (
          <div key={shadow.token} className={`flex h-20 items-center justify-center rounded-[var(--radius-surface,0.5rem)] bg-paper ${shadow.className}`}>
            <code className="font-mono text-caption text-ink-soft">{shadow.token}</code>
          </div>
        ))}
        {RADII.map((radius) => (
          <div key={radius.token} className={`flex h-20 items-center justify-center border border-hairline-strong ${radius.className}`}>
            <code className="font-mono text-caption text-ink-soft">{radius.token}</code>
          </div>
        ))}
      </StateGrid>
    </Demo>
  );
}

function SpacingSection() {
  return (
    <Demo title="间距" description="4px 步进;页面只用这些档位。">
      <div className="flex flex-col gap-2">
        {SPACING.map((space) => (
          <div key={space.step} className="flex items-center gap-3">
            <code className="w-10 shrink-0 font-mono text-caption text-ink-faint">{space.step}</code>
            <span className={`h-3 ${space.className} bg-[rgb(var(--amber))]`} aria-hidden="true" />
            <span className="text-caption text-ink-soft tabular-nums">{space.step * 4}px</span>
          </div>
        ))}
      </div>
    </Demo>
  );
}

function MotionSection() {
  const durations = Object.entries(DURATION) as Array<[keyof typeof DURATION, number]>;
  return (
    <Demo title="动效" description="时长取自 DURATION / --duration-*;系统开启减弱动效时一律跳过动画。">
      <div className="grid grid-cols-1 gap-6 ws-lg:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body">
          {durations.map(([key, seconds]) => (
            <div key={key} className="contents">
              <dt className="font-mono text-caption text-ink-faint">{DURATION_CSS_VAR[key]}</dt>
              <dd className="text-ink tabular-nums">{Math.round(seconds * 1000)} ms</dd>
            </div>
          ))}
        </dl>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body">
          {Object.entries(MOTION).map(([key, preset]) => (
            <div key={key} className="contents">
              <dt className="font-mono text-caption text-ink-faint">MOTION.{key}</dt>
              <dd className="text-ink tabular-nums">{Math.round(preset.duration * 1000)} ms</dd>
            </div>
          ))}
        </dl>
      </div>
    </Demo>
  );
}

export default function FoundationsPage() {
  return (
    <>
      <ColorSection />
      <TypeScaleSection />
      <DensitySection />
      <SurfaceSection />
      <SpacingSection />
      <MotionSection />
    </>
  );
}
