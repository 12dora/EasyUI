"use client";

import { Icon, ICON_SIZES, glyphs, type IconGlyph } from "@easy-enterprise/ui/icons";

import { Demo, Variant } from "../demo";

const GLYPH_NAMES = Object.keys(glyphs) as IconGlyph[];
const SIZES = [ICON_SIZES.sm, ICON_SIZES.md, ICON_SIZES.lg] as const;

function GlyphCell({ glyph }: { glyph: IconGlyph }) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-2 py-2 text-ink" data-part="icon-cell">
      <span className="flex items-center gap-3">
        {SIZES.map((size) => (
          <Icon key={size} glyph={glyph} size={size} />
        ))}
      </span>
      <span className="w-full truncate text-center text-caption text-ink-faint">{glyph}</span>
    </li>
  );
}

function GlyphGridDemo() {
  return (
    <Demo title="全部字形" description={`共 ${GLYPH_NAMES.length} 个;每格依次为 14 / 16 / 20 px。`}>
      <ul className="grid grid-cols-2 gap-2 ws-md:grid-cols-4 ws-xl:grid-cols-6">
        {GLYPH_NAMES.map((glyph) => (
          <GlyphCell key={glyph} glyph={glyph} />
        ))}
      </ul>
    </Demo>
  );
}

function AlignDemo() {
  return (
    <Demo title="对齐">
      <div className="flex flex-col gap-4">
        <Variant label="行内(与文字基线对齐)">
          <p className="text-body text-ink">
            <Icon glyph="info" size={ICON_SIZES.sm} /> 数据截至 10:30
          </p>
        </Variant>
        <Variant label="flex 行内(items-center)">
          <p className="flex items-center gap-1 text-body text-ink">
            <Icon glyph="alertTriangle" /> 3 笔应收已逾期
          </p>
        </Variant>
        <Variant label="独立图标(label → role=img)">
          <Icon glyph="checkCircle" size={ICON_SIZES.lg} label="已完成" />
        </Variant>
      </div>
    </Demo>
  );
}

export default function IconPage() {
  return (
    <div data-gallery-page="icon" className="flex flex-col gap-8">
      <GlyphGridDemo />
      <AlignDemo />
    </div>
  );
}
