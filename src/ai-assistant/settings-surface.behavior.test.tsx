// @vitest-environment happy-dom
/** 用户风险:没改令牌却把已存的清掉、宿主重渲染冲掉正在填的内容、http 地址被保存、用旧连接测试出误导结果。 */
import { describe, expect, it, vi } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { byId, installAiHooks, mountAi, must, type } from "./ai-assistant.test-support";
import type { AiSettings } from "./ai-settings-types";
import { AiSettingsSurface } from "./settings-surface";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installAiHooks();

const SETTINGS: AiSettings = {
  enabled: true, baseUrl: "https://ai.example.com", appId: "example-app", tokenSaved: true, model: "m", maxOutputTokens: 8000, timeoutSeconds: 180,
  tasks: [{ key: "inquiry", name: "询价", enabled: true }],
  dailyRunsPerPerson: 50, concurrentPerPerson: 2, concurrentTotal: 4, dailyTokens: 3_000_000, retentionDays: 30,
};

const node = (onSave: () => Promise<void>, onTest?: () => Promise<{ ok: boolean; message?: string }>) => (
  <AiSettingsSurface settings={{ ...SETTINGS }} models={[{ id: "m", name: "标准", efforts: ["low"] }]} onSave={onSave} onTest={onTest} locale="zh-CN" testId="s" />
);

describe("AiSettingsSurface", () => {
  it("没有修改时不出保存栏;保存不带未填的令牌,也不带只读项", async () => {
    const onSave = vi.fn(async () => undefined);
    const view = await mountAi(node(onSave));
    expect(byId("s-save")).toBeNull();
    await type("s-app-id", "app-2");
    await view.rerender(node(onSave));
    expect((must("s-app-id") as HTMLInputElement).value).toBe("app-2");
    await click(must("s-save-save"));
    await settle(30);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ appId: "app-2", tasks: SETTINGS.tasks }));
    const saved = (onSave.mock.calls as unknown as [Record<string, unknown>][])[0]![0];
    expect(saved).not.toHaveProperty("token");
    expect(saved).not.toHaveProperty("tokenSaved");
  });

  it("地址必须是 https", async () => {
    const onSave = vi.fn(async () => undefined);
    await mountAi(node(onSave));
    await type("s-base-url", "http://ai.example.com");
    await click(must("s-save-save"));
    await settle(30);
    expect(onSave).not.toHaveBeenCalled();
    expect(must("s").textContent).toContain("请填写 https:// 开头的地址");
  });

  it("未启用时没有默认模型也能保存连接;启用时指出要选模型,不提交", async () => {
    const onSave = vi.fn(async () => undefined);
    const fresh = { ...SETTINGS, enabled: false, tokenSaved: false, model: "", baseUrl: "", appId: "" };
    const surface = (settings: AiSettings) => <AiSettingsSurface settings={settings} models={[]} onSave={onSave} locale="zh-CN" testId="s" />;
    const view = await mountAi(surface(fresh));
    expect(must("s").textContent).toContain("连接保存后可选择");
    await type("s-base-url", "https://ai.example.com");
    await type("s-app-id", "example-app");
    await type("s-token", "t");
    await click(must("s-save-save"));
    await settle(30);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ enabled: false, model: "", token: "t" }));
    await view.rerender(surface({ ...SETTINGS, enabled: false, model: "" }));
    await click(must("s-enabled"));
    await click(must("s-save-save"));
    await settle(30);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(must("s").querySelectorAll("[aria-invalid='true']")).toHaveLength(1);
  });

  it("未启用时可清空已保存的连接", async () => {
    const onSave = vi.fn(async () => undefined);
    await mountAi(<AiSettingsSurface settings={{ ...SETTINGS, enabled: false }} models={[]} onSave={onSave} locale="zh-CN" testId="s" />);
    await type("s-base-url", "");
    await click(must("s-save-save"));
    await settle(30);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ enabled: false, baseUrl: "" }));
  });

  it("测试连接:有未保存的修改时不测;失败写明原因", async () => {
    const onTest = vi.fn(async () => ({ ok: false, message: "令牌无效" }));
    await mountAi(node(async () => undefined, onTest));
    await click(must("s-test"));
    await settle();
    expect(must("s-test-result").textContent).toContain("令牌无效");
    await type("s-app-id", "x");
    await click(must("s-test"));
    expect(onTest).toHaveBeenCalledTimes(1);
  });
});
