/**
 * 深色外观的 antd 算法:先跑 `darkAlgorithm` 推导派生色(描边、悬停底、填充叠色都按深色推),再把种子颜色钉回
 * EasyUI 给的值 —— antd 6 的深色算法会把种子色本身也改写(`colorPrimary` #C1D3FF → #A7B6DC),
 * 那样主按钮 / 链接 / 状态色就和原生 EasyUI 控件对不上了。
 */
import { theme } from "antd";

type MappingAlgorithm = typeof theme.darkAlgorithm;

const SEED_COLOURS = ["colorPrimary", "colorSuccess", "colorWarning", "colorError", "colorInfo", "colorLink", "colorTextBase", "colorBgBase"] as const;

const pinSeedColours: MappingAlgorithm = (seed, map) => {
  const pinned = { ...(map ?? theme.defaultAlgorithm(seed)) };
  for (const key of SEED_COLOURS) {
    if (seed[key]) (pinned as Record<string, unknown>)[key] = seed[key];
  }
  return pinned;
};

/** `EasyAntdConfig` 在深色外观下用的算法链(宿主自己拼 `ConfigProvider` 时也可直接用)。 */
export const EASY_ANTD_DARK_ALGORITHM: MappingAlgorithm[] = [theme.darkAlgorithm, pinSeedColours];
