import { DEFAULT_WATERMARK_SETTINGS, type WatermarkAdapter, type WatermarkIdentity, type WatermarkResolution, type WatermarkSettings } from "@easy-enterprise/ui/watermark";

/* 水印陈列用的内存数据口:设置存在闭包里,还原固定回一位示例账号(陈列站没有服务端验签)。 */

export const WATERMARK_DEMO_IDENTITY: WatermarkIdentity = { name: "王小明", username: "wangxm", employeeNumber: "ET-00123" };

function cannedResolution(): WatermarkResolution {
  return {
    valid: true,
    version: 1,
    siteId: 0,
    siteMatch: true,
    wmId: 42,
    minute: 0,
    time: new Date().toISOString(),
    user: { userId: "u-42", name: "王小明", username: "wangxm", employeeNumber: "ET-00123", email: "wangxm@example.com", active: true },
  };
}

export function createMemoryWatermarkAdapter(initial: Partial<WatermarkSettings> = {}): WatermarkAdapter {
  let stored: WatermarkSettings = { ...DEFAULT_WATERMARK_SETTINGS, ...initial };
  const listeners = new Set<(settings: WatermarkSettings) => void>();
  return {
    loadSettings: async () => stored,
    saveSettings: async (next) => {
      stored = next;
      for (const listener of [...listeners]) listener(stored);
      return stored;
    },
    loadSession: async () => null,
    resolve: async () => cannedResolution(),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
