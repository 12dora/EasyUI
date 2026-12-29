/**
 * Delta(涨跌幅胶囊)读屏方向说明的默认文案(纯数据, 服务端也可 import)。
 * `stat-card.tsx` 按原名再导出, 旧的 import 路径照旧可用。
 */
import type { BilingualLabels } from "../label-locale";

/** 读屏用的方向说明。 */
export interface DeltaLabels {
  up: string;
  down: string;
  flat: string;
}

/**
 * 方向说明的中英缺省。`Delta` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值,
 * `labels` 逐键覆盖(某键传 `""` 则只念数字)。
 */
export const DELTA_LABEL_CATALOG: BilingualLabels<DeltaLabels> = {
  name: "delta",
  "zh-CN": { up: "上升", down: "下降", flat: "持平" },
  en: { up: "Up", down: "Down", flat: "No change" },
};
