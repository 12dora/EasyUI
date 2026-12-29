/**
 * 共享的浅色基准 / 深色调色板与阴影配方。
 *
 * - 浅色:画布(paper-deep)浅灰,卡片(paper)白,`paper-subtle` 是表头 / 悬停 / 内嵌面板的弱底面,
 *   `paper-soft` 是原生输入框填充(白)。
 * - 深色只有一套:画布最深、卡片抬高一级(≥ 1.2:1)、弱底面再高一级 —— 层级主要靠明度,卡片另加一档极弱投影。
 * - 遮罩与阴影墨色:浅色取正文色,深色纯黑(沿用 `--ink` 会在深色下变成白雾)。
 */
import type { NeutralToken, PaletteToken, ShadowSet } from "./palette-types";

type Semantic = Extract<PaletteToken, "signal" | "signalInk" | "signalSoft" | "bond" | "evergreen" | "evergreenInk" | "evergreenSoft" | "plum" | "plumInk" | "statusDraft" | "statusPending" | "statusPendingInk" | "statusPendingSoft" | "statusActive" | "statusStop" | "statusArchive" | "overlayScrim" | "shadowInk">;

export const LIGHT_NEUTRALS: Readonly<Record<NeutralToken, string>> = {
  paper: "#FFFFFF",
  paperDeep: "#F4F5F7",
  paperSoft: "#FFFFFF",
  paperSubtle: "#F7F8FA",
  ink: "#1F2329",
  inkSoft: "#4E5969",
  inkFaint: "#646A73",
  hairline: "#E3E6EB",
  hairlineStrong: "#CDD2D9",
  hairlineSoft: "#EEF0F3",
};

/**
 * 浅色语义色(所有预设共用)。成功 / 警告 / 危险各有填充、文字与实色浅底(`-soft`)。
 * 浅底是实色而不是透明叠色:提示条 / 徽标落在灰画布上时,透明叠色会变暗,文字掉到 AA 以下。
 */
export const LIGHT_SEMANTIC: Readonly<Record<Semantic, string>> = {
  signal: "#E5484D",
  signalInk: "#CB2634",
  signalSoft: "#FDECEE",
  bond: "#4F46E5",
  evergreen: "#16A34A",
  evergreenInk: "#0B7A45",
  evergreenSoft: "#E7F6EE",
  plum: "#C026D3",
  plumInk: "#A21CAF",
  statusDraft: "#838B97",
  statusPending: "#E8920C",
  statusPendingInk: "#A35C00",
  statusPendingSoft: "#FFF3E0",
  statusActive: "#16A34A",
  statusStop: "#E5484D",
  statusArchive: "#4E5969",
  overlayScrim: "#1F2329",
  shadowInk: "#1F2329",
};

/**
 * 深色层级(0.34 拉开):画布 `#0D0E10` → 卡片 `#202227`(1.21:1,原 1.08:1 几乎融进画布)→ 弱底面 `#282A30`;
 * 发丝线随之抬一档(卡片上 1.34:1),弱文字 `#9198A1` 在最亮的弱底面上仍 ≥ 4.5:1。卡片另有一档极弱阴影(见 DARK_SHADOWS)。
 */
export const DARK_NEUTRALS: Readonly<Record<NeutralToken, string>> = {
  paper: "#202227",
  paperDeep: "#0D0E10",
  paperSoft: "#282A30",
  paperSubtle: "#282A30",
  ink: "#E8EAED",
  inkSoft: "#A8ADB5",
  inkFaint: "#9198A1",
  hairline: "#34373E",
  hairlineStrong: "#43464E",
  hairlineSoft: "#2B2D33",
};

export const DARK_SEMANTIC: Readonly<Record<Semantic, string>> = {
  signal: "#FF6B6B",
  signalInk: "#FF8A8A",
  signalSoft: "#3D1E21",
  bond: "#8F98F0",
  evergreen: "#3DD68C",
  evergreenInk: "#5BE0A0",
  evergreenSoft: "#17342A",
  plum: "#D946EF",
  plumInk: "#E879F9",
  statusDraft: "#6B7079",
  statusPending: "#F5B342",
  statusPendingInk: "#F5C066",
  statusPendingSoft: "#3A2E14",
  statusActive: "#3DD68C",
  statusStop: "#FF6B6B",
  statusArchive: "#A8ADB5",
  overlayScrim: "#000000",
  shadowInk: "#000000",
};

/** 浅色阴影 —— 与 theme.css `:root` 的 `--shadow-*` 逐字一致。 */
export const LIGHT_SHADOWS: ShadowSet = {
  card: "0 1px 2px rgb(var(--shadow-ink) / 0.05)",
  raised: "0 6px 16px -4px rgb(var(--shadow-ink) / 0.10), 0 2px 4px -2px rgb(var(--shadow-ink) / 0.06)",
  overlay: "0 18px 40px -12px rgb(var(--shadow-ink) / 0.22)",
};

/** 深色阴影:卡片一档极弱的纯黑投影(层级主要靠明度差 + 发丝线,投影只补边缘);浮层用纯黑墨色、加深透明度。 */
export const DARK_SHADOWS: ShadowSet = {
  card: "0 1px 2px rgb(var(--shadow-ink) / 0.40)",
  raised: "0 8px 20px -4px rgb(var(--shadow-ink) / 0.45), 0 2px 4px -2px rgb(var(--shadow-ink) / 0.35)",
  overlay: "0 20px 48px -12px rgb(var(--shadow-ink) / 0.60)",
};
