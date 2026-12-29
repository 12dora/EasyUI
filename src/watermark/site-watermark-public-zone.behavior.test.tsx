// @vitest-environment happy-dom
/**
 * 用户风险:明水印的显示范围(全部 / 仅外网)没按设置与网络区域生效——内网被「仅外网」的水印盖住、外网反而没有;
 * 管理员明确关掉明水印后外网仍被强制;外网在设置读取期间 / 读取失败时裸奔(截图无水印、追不到人);
 * 不用 `PublicZoneProvider` 的宿主传了 `publicZone` 却被上下文盖掉。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { PublicZoneProvider } from "../public-zone/context";
import type { WatermarkAdapter } from "./adapter";
import { scopedWatermarkSettings } from "./scope";
import { SiteWatermark } from "./site-watermark";
import { DEFAULT_WATERMARK_SETTINGS, PLATFORM_DEFAULT_WATERMARK_SETTINGS, type WatermarkSettings } from "./types";

const seen = vi.hoisted(() => ({ settings: [] as WatermarkSettings[] }));

vi.mock("./easy-watermark", () => ({
  EasyWatermark: ({ settings, children }: { settings: WatermarkSettings; children: ReactNode }) => {
    seen.settings.push(settings);
    return <>{children}</>;
  },
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADMIN: WatermarkSettings = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, visibleScope: "all", invisibleEnabled: true, includeAccount: true, customText: "内部资料" };
const PUBLIC_ONLY: WatermarkSettings = { ...ADMIN, visibleScope: "public" };
const VISIBLE_OFF: WatermarkSettings = { ...ADMIN, visibleEnabled: false, visibleScope: "public" };

function adapter(settings: WatermarkSettings): WatermarkAdapter {
  return {
    loadSettings: async () => settings,
    saveSettings: async (next) => next,
    loadSession: async () => null,
    subscribe: () => () => undefined,
  };
}

/** 设置读取永远不落定(读取期间)。 */
function pendingAdapter(): WatermarkAdapter {
  return { ...adapter(ADMIN), loadSettings: () => new Promise<WatermarkSettings>(() => undefined) };
}

function failingAdapter(): WatermarkAdapter {
  return { ...adapter(ADMIN), loadSettings: async () => Promise.reject(new Error("network")) };
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  seen.settings.length = 0;
});

function last(): WatermarkSettings {
  const value = seen.settings.at(-1);
  if (!value) throw new Error("EasyWatermark 没渲染");
  return value;
}

async function show(node: ReactNode): Promise<void> {
  view = await mount(node);
  await settle();
}

const IDENTITY = { name: "王小明", employeeNumber: "E00123" };

function site(source: WatermarkAdapter, publicZone?: boolean) {
  return (
    <SiteWatermark adapter={source} accountKey="u1" identity={IDENTITY} publicZone={publicZone}>
      内容
    </SiteWatermark>
  );
}

describe("scopedWatermarkSettings", () => {
  it("明水印显示 = 开着 && (范围「全部」|| 外网)", () => {
    expect(scopedWatermarkSettings(ADMIN, false).visibleEnabled).toBe(true);
    expect(scopedWatermarkSettings(ADMIN, true).visibleEnabled).toBe(true);
    expect(scopedWatermarkSettings(PUBLIC_ONLY, false).visibleEnabled).toBe(false);
    expect(scopedWatermarkSettings(PUBLIC_ONLY, true).visibleEnabled).toBe(true);
    expect(scopedWatermarkSettings(VISIBLE_OFF, true).visibleEnabled).toBe(false);
    expect(scopedWatermarkSettings(VISIBLE_OFF, false).visibleEnabled).toBe(false);
  });

  it("只改明水印开关:内容行、样式、隐水印与范围原样保留;结果不变时返回同一对象", () => {
    expect(scopedWatermarkSettings(PUBLIC_ONLY, false)).toEqual({ ...PUBLIC_ONLY, visibleEnabled: false });
    expect(scopedWatermarkSettings(ADMIN, true)).toBe(ADMIN);
    expect(scopedWatermarkSettings(VISIBLE_OFF, true)).toBe(VISIBLE_OFF);
  });
});

describe("SiteWatermark 显示范围", () => {
  it("内网 + 全部:显示;内网 + 仅外网:不显示;内容行与隐水印照设置", async () => {
    await show(site(adapter(ADMIN), false));
    expect(last()).toEqual(ADMIN);
    await view?.unmount();
    await show(site(adapter(PUBLIC_ONLY), false));
    expect(last()).toEqual({ ...PUBLIC_ONLY, visibleEnabled: false });
    expect(last().invisibleEnabled).toBe(true);
    expect(last().customText).toBe("内部资料");
  });

  it("外网 + 仅外网 / 外网 + 全部:显示,不再强制加工号末 4 位与日期时间", async () => {
    await show(
      <PublicZoneProvider zone="public">
        <SiteWatermark adapter={adapter(PUBLIC_ONLY)} accountKey="u1" identity={IDENTITY}>内容</SiteWatermark>
      </PublicZoneProvider>,
    );
    expect(last()).toEqual(PUBLIC_ONLY);
    expect(last().includeEmployeeTail).toBe(false);
    expect(last().includeDatetime).toBe(false);
    await view?.unmount();
    await show(
      <PublicZoneProvider zone="public">
        <SiteWatermark adapter={adapter(ADMIN)} accountKey="u1" identity={IDENTITY}>内容</SiteWatermark>
      </PublicZoneProvider>,
    );
    expect(last()).toEqual(ADMIN);
  });

  it("管理员关掉明水印:外网也不再强制", async () => {
    await show(
      <PublicZoneProvider zone="public">
        <SiteWatermark adapter={adapter(VISIBLE_OFF)} accountKey="u1" identity={IDENTITY}>内容</SiteWatermark>
      </PublicZoneProvider>,
    );
    expect(last().visibleEnabled).toBe(false);
    expect(last().invisibleEnabled).toBe(true);
  });

  it("设置对象缺 visibleScope(自建 adapter / 夹具)且明水印开着:内网照常显示", async () => {
    const { visibleScope: _scope, ...legacy } = ADMIN;
    await show(site(adapter(legacy as WatermarkSettings), false));
    expect(last().visibleEnabled).toBe(true);
    expect(last().visibleScope).toBe("all");
  });

  it("没挂 Provider 与 internal:都按内网", async () => {
    await show(<SiteWatermark adapter={adapter(PUBLIC_ONLY)} accountKey="u1" identity={IDENTITY}>内容</SiteWatermark>);
    expect(last().visibleEnabled).toBe(false);
    await view?.unmount();
    await show(
      <PublicZoneProvider zone="internal">
        <SiteWatermark adapter={adapter(PUBLIC_ONLY)} accountKey="u1" identity={IDENTITY}>内容</SiteWatermark>
      </PublicZoneProvider>,
    );
    expect(last().visibleEnabled).toBe(false);
  });
});

describe("SiteWatermark 外网兜底", () => {
  it("外网读取期间:用平台缺省(明水印开 + 工号末 4 位 + 日期时间),不等读取", async () => {
    await show(site(pendingAdapter(), true));
    expect(last()).toEqual(PLATFORM_DEFAULT_WATERMARK_SETTINGS);
    expect(last().visibleEnabled).toBe(true);
  });

  it("外网读取失败:仍用平台缺省", async () => {
    await show(site(failingAdapter(), true));
    expect(last()).toEqual(PLATFORM_DEFAULT_WATERMARK_SETTINGS);
  });

  it("外网读到设置后以设置为准(管理员关掉明水印则不再显示)", async () => {
    await show(site(adapter(VISIBLE_OFF), true));
    expect(seen.settings[0]).toEqual(PLATFORM_DEFAULT_WATERMARK_SETTINGS);
    expect(last()).toEqual({ ...VISIBLE_OFF, visibleEnabled: false });
  });

  it("身份未落定(accountKey 为 null)的外网:同样用平台缺省", async () => {
    await show(
      <SiteWatermark adapter={adapter(ADMIN)} accountKey={null} identity={IDENTITY} publicZone>
        内容
      </SiteWatermark>,
    );
    expect(last()).toEqual(PLATFORM_DEFAULT_WATERMARK_SETTINGS);
  });

  it("内网读取期间 / 读取失败:仍是两项都关", async () => {
    await show(site(pendingAdapter(), false));
    expect(last()).toEqual(DEFAULT_WATERMARK_SETTINGS);
    await view?.unmount();
    await show(site(failingAdapter(), false));
    expect(last()).toEqual(DEFAULT_WATERMARK_SETTINGS);
  });
});

describe("SiteWatermark publicZone 属性", () => {
  it("显式 publicZone 覆盖上下文:Provider 说外网、属性说内网 → 按内网;反之亦然", async () => {
    await show(
      <PublicZoneProvider zone="public">
        <SiteWatermark adapter={adapter(PUBLIC_ONLY)} accountKey="u1" identity={IDENTITY} publicZone={false}>内容</SiteWatermark>
      </PublicZoneProvider>,
    );
    expect(last().visibleEnabled).toBe(false);
    await view?.unmount();
    await show(
      <PublicZoneProvider zone="internal">
        <SiteWatermark adapter={adapter(PUBLIC_ONLY)} accountKey="u1" identity={IDENTITY} publicZone>内容</SiteWatermark>
      </PublicZoneProvider>,
    );
    expect(last().visibleEnabled).toBe(true);
  });

  it("不挂 Provider、只传属性:外网显示,兜底同样生效", async () => {
    await show(site(adapter(PUBLIC_ONLY), true));
    expect(last().visibleEnabled).toBe(true);
    await view?.unmount();
    await show(site(pendingAdapter(), true));
    expect(last()).toEqual(PLATFORM_DEFAULT_WATERMARK_SETTINGS);
  });
});
