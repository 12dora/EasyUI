// @vitest-environment happy-dom
/**
 * 用户风险:改了「外观」里的行高 / 行距,点下去没反应(等往返才变)、失败了不回滚也不提示、
 * 成功后下一次身份复查又把旧档位顶回来。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { act } from "react";

import { useAmountScale } from "../amount-scale";
import { useWeightScale } from "../weight-scale";
import { useAppearance } from "../appearance/appearance-provider";
import { useRowSpacing } from "../row-spacing";
import { useTableDensity } from "../table/table-density";
import { AccountPreferenceProvider, type AccountPreferenceProviderProps } from "./account-preference";
import { byTestId, click, mount, settle, type MountedView } from "./behavior-test-utils";
import { ENTERPRISE_GENERAL_UPDATED_EVENT } from "./general-settings-store";
import type { EnterpriseGeneralSettingsValue } from "./general-settings-surface";
import type { EnterpriseAccountPreferences } from "./shell-session/types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute("data-ui-density");
  for (const name of ["data-theme", "data-accent", "data-color-scheme"]) document.documentElement.removeAttribute(name);
  document.cookie = "easy-ui-appearance=; path=/; max-age=0";
});

function Probe() {
  const { density, setDensity, saving } = useTableDensity();
  const { rowSpacing, setRowSpacing } = useRowSpacing();
  return (
    <>
      <button type="button" data-test-id="density" data-value={density} data-saving={String(saving)} onClick={() => void setDensity("comfortable")} />
      <button type="button" data-test-id="spacing" data-value={rowSpacing} onClick={() => void setRowSpacing("comfortable")} />
      <button type="button" data-test-id="spacing-cozy" onClick={() => void setRowSpacing("cozy")} />
    </>
  );
}

const IDENTITY = { accountId: "acc-1", tableDensity: "compact" as const, rowSpacing: "compact" as const };

function deferred() {
  let resolve: (value: EnterpriseAccountPreferences) => void = () => undefined;
  let reject: (cause: unknown) => void = () => undefined;
  const promise = new Promise<EnterpriseAccountPreferences>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

async function render(props: Partial<AccountPreferenceProviderProps> & Pick<AccountPreferenceProviderProps, "save">) {
  view = await mount(<AccountPreferenceProvider identity={IDENTITY} locale="zh-CN" {...props}><Probe /></AccountPreferenceProvider>);
  return view.host;
}

describe("AccountPreferenceProvider", () => {
  it("乐观换档,成功后回写快照", async () => {
    const pending = deferred();
    const save = vi.fn(() => pending.promise);
    const onSaved = vi.fn();
    const host = await render({ save, onSaved });
    await click(byTestId(host, "density"));
    expect(byTestId(host, "density").dataset.value).toBe("comfortable");
    expect(byTestId(host, "density").dataset.saving).toBe("true");
    expect(save).toHaveBeenCalledWith({ tableDensity: "comfortable" });
    pending.resolve({ tableDensity: "comfortable", rowSpacing: "compact" });
    await settle();
    expect(byTestId(host, "density").dataset.saving).toBe("false");
    expect(onSaved).toHaveBeenCalledWith({ locale: "zh-CN", accountId: "acc-1", generation: 0 }, "tableDensity", "comfortable");
  });

  it("行距三档:选「适中」乐观换到 cozy,写回 { rowSpacing: \"cozy\" } 并发布到 <html>", async () => {
    const save = vi.fn(() => deferred().promise);
    const host = await render({ save });
    await click(byTestId(host, "spacing-cozy"));
    expect(byTestId(host, "spacing").dataset.value).toBe("cozy");
    expect(document.documentElement.getAttribute("data-ui-density")).toBe("cozy");
    expect(save).toHaveBeenCalledWith({ rowSpacing: "cozy" });
  });

  it("失败回滚到身份里的值并调用 onError", async () => {
    const pending = deferred();
    const onError = vi.fn();
    const host = await render({ save: () => pending.promise, onError });
    await click(byTestId(host, "spacing"));
    expect(byTestId(host, "spacing").dataset.value).toBe("comfortable");
    expect(document.documentElement.getAttribute("data-ui-density")).toBe("comfortable");
    pending.reject(new Error("offline"));
    await settle();
    expect(byTestId(host, "spacing").dataset.value).toBe("compact");
    expect(onError).toHaveBeenCalledWith("rowSpacing", expect.any(Error));
  });

  it("会话代数变化后,在途写回的结果不再落地", async () => {
    const pending = deferred();
    const onSaved = vi.fn();
    const save = () => pending.promise;
    const host = await render({ save, onSaved });
    await click(byTestId(host, "density"));
    await view?.rerender(<AccountPreferenceProvider identity={IDENTITY} locale="zh-CN" generation={1} save={save} onSaved={onSaved}><Probe /></AccountPreferenceProvider>);
    expect(byTestId(host, "density").dataset.value).toBe("compact");
    pending.resolve({ tableDensity: "comfortable", rowSpacing: "compact" });
    await settle();
    expect(onSaved).not.toHaveBeenCalled();
    expect(byTestId(host, "density").dataset.value).toBe("compact");
  });
});

function AppearanceProbe() {
  const { resolved, user, locked, saving, setUser } = useAppearance();
  return (
    <>
      <button type="button" data-test-id="appearance" data-theme={resolved.theme} data-user-theme={user.theme} data-locked={String(locked)} data-saving={String(saving)} onClick={() => setUser({ theme: "jade" })} />
      <button type="button" data-test-id="scheme" onClick={() => setUser({ colorScheme: "dark" })} />
      <button type="button" data-test-id="indigo" onClick={() => setUser({ theme: "indigo" })} />
      <button type="button" data-test-id="follow" onClick={() => setUser({ theme: "site", accent: "site", colorScheme: "site" })} />
    </>
  );
}

const GENERAL: EnterpriseGeneralSettingsValue = {
  titleZh: "",
  titleEn: "",
  subtitleZh: "",
  subtitleEn: "",
  footerHtmlZh: "",
  footerHtmlEn: "",
  logoDataUrl: null,
  appearanceTheme: "corporate",
  appearanceAccent: null,
  appearanceColorScheme: "light",
  appearanceLocked: false,
};

async function renderAppearance(props: Partial<AccountPreferenceProviderProps> & Pick<AccountPreferenceProviderProps, "save">) {
  view = await mount(<AccountPreferenceProvider identity={IDENTITY} locale="zh-CN" generalSettings={GENERAL} {...props}><AppearanceProbe /></AccountPreferenceProvider>);
  return view.host;
}

describe("AccountPreferenceProvider 个人外观", () => {
  it("全站外观取自通用设置;个人缺省跟随全站", async () => {
    const host = await renderAppearance({ save: vi.fn() });
    expect(byTestId(host, "appearance").dataset.theme).toBe("corporate");
    expect(byTestId(host, "appearance").dataset.userTheme).toBe("site");
    expect(document.documentElement.getAttribute("data-theme")).toBe("corporate");
  });

  it("身份里的个人外观生效", async () => {
    const host = await renderAppearance({ save: vi.fn(), identity: { ...IDENTITY, theme: "orange", colorScheme: "dark" } });
    expect(byTestId(host, "appearance").dataset.theme).toBe("orange");
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("dark");
  });

  it("改个人外观:乐观生效,一次只送一个键,成功回写快照", async () => {
    const pending = deferred();
    const save = vi.fn(() => pending.promise);
    const onSaved = vi.fn();
    const host = await renderAppearance({ save, onSaved });
    await click(byTestId(host, "appearance"));
    expect(save).toHaveBeenCalledWith({ theme: "jade" });
    expect(byTestId(host, "appearance").dataset.theme).toBe("jade");
    expect(byTestId(host, "appearance").dataset.saving).toBe("true");
    expect(document.documentElement.getAttribute("data-theme")).toBe("jade");
    pending.resolve({ tableDensity: "compact", rowSpacing: "compact", theme: "jade" });
    await settle();
    expect(onSaved).toHaveBeenCalledWith({ locale: "zh-CN", accountId: "acc-1", generation: 0 }, "theme", "jade");
    expect(byTestId(host, "appearance").dataset.saving).toBe("false");
  });

  it("老后端答复不带外观键:沿用刚送出的值", async () => {
    const onSaved = vi.fn();
    const host = await renderAppearance({ save: vi.fn().mockResolvedValue({ tableDensity: "compact", rowSpacing: "compact" }), onSaved });
    await click(byTestId(host, "scheme"));
    await settle();
    expect(onSaved).toHaveBeenCalledWith(expect.anything(), "colorScheme", "dark");
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("dark");
  });

  it("失败回滚并调用 onError", async () => {
    const onError = vi.fn();
    const host = await renderAppearance({ save: vi.fn().mockRejectedValue(new Error("offline")), onError });
    await click(byTestId(host, "appearance"));
    await settle();
    expect(byTestId(host, "appearance").dataset.theme).toBe("corporate");
    expect(onError).toHaveBeenCalledWith("theme", expect.any(Error));
  });

  it("管理员锁定:个人外观不生效,也不写回", async () => {
    const save = vi.fn();
    const host = await renderAppearance({ save, generalSettings: { ...GENERAL, appearanceLocked: true }, identity: { ...IDENTITY, theme: "orange" } });
    expect(byTestId(host, "appearance").dataset.theme).toBe("corporate");
    expect(byTestId(host, "appearance").dataset.locked).toBe("true");
    await click(byTestId(host, "appearance"));
    expect(save).not.toHaveBeenCalled();
  });

  it("通用设置更新事件到达:全站外观实时换上", async () => {
    const host = await renderAppearance({ save: vi.fn() });
    await act(async () => {
      window.dispatchEvent(new CustomEvent(ENTERPRISE_GENERAL_UPDATED_EVENT, { detail: { ...GENERAL, appearanceTheme: "cloud", appearanceColorScheme: "dark" } }));
    });
    expect(byTestId(host, "appearance").dataset.theme).toBe("cloud");
    expect(document.documentElement.getAttribute("data-theme")).toBe("cloud");
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("dark");
  });
});

/** 每次 save 一个待定的答复,按调用顺序取。 */
function queuedSave() {
  const calls: { patch: Partial<EnterpriseAccountPreferences>; reply: ReturnType<typeof deferred> }[] = [];
  const save = vi.fn((patch: Partial<EnterpriseAccountPreferences>) => {
    const reply = deferred();
    calls.push({ patch, reply });
    return reply.promise;
  });
  return { save, calls };
}

const CONFIRMED = { tableDensity: "compact", rowSpacing: "compact" } as const;

describe("AccountPreferenceProvider 个人外观:在途时连续改", () => {
  it("在途时又改:落定后补发最后一次(后写胜),界面一直显示最新值", async () => {
    const { save, calls } = queuedSave();
    const onSaved = vi.fn();
    const host = await renderAppearance({ save, onSaved });
    await click(byTestId(host, "appearance"));
    await click(byTestId(host, "indigo"));
    expect(save.mock.calls.map(([patch]) => patch)).toEqual([{ theme: "jade" }]);
    expect(document.documentElement.getAttribute("data-theme")).toBe("indigo");
    calls[0].reply.resolve({ ...CONFIRMED, theme: "jade" });
    await settle();
    expect(save.mock.calls.map(([patch]) => patch)).toEqual([{ theme: "jade" }, { theme: "indigo" }]);
    expect(byTestId(host, "appearance").dataset.theme).toBe("indigo");
    expect(byTestId(host, "appearance").dataset.saving).toBe("true");
    calls[1].reply.resolve({ ...CONFIRMED, theme: "indigo" });
    await settle();
    expect(byTestId(host, "appearance").dataset.theme).toBe("indigo");
    expect(byTestId(host, "appearance").dataset.saving).toBe("false");
    expect(document.documentElement.getAttribute("data-theme")).toBe("indigo");
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith(expect.anything(), "theme", "indigo");
  });

  it("先发的失败但还有排队值:照发排队值;最后一次也失败才回滚并提示一次", async () => {
    const { save, calls } = queuedSave();
    const onError = vi.fn();
    const host = await renderAppearance({ save, onError });
    await click(byTestId(host, "appearance"));
    await click(byTestId(host, "indigo"));
    calls[0].reply.reject(new Error("offline"));
    await settle();
    expect(onError).not.toHaveBeenCalled();
    expect(save).toHaveBeenLastCalledWith({ theme: "indigo" });
    expect(byTestId(host, "appearance").dataset.theme).toBe("indigo");
    calls[1].reply.reject(new Error("offline"));
    await settle();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(byTestId(host, "appearance").dataset.theme).toBe("corporate");
    expect(document.documentElement.getAttribute("data-theme")).toBe("corporate");
  });

  it("「跟随全站」三键:在途的键排队补发,其余两键立即发", async () => {
    const { save, calls } = queuedSave();
    const host = await renderAppearance({ save, identity: { ...IDENTITY, accent: "rouge", colorScheme: "dark" } });
    await click(byTestId(host, "appearance"));
    await click(byTestId(host, "follow"));
    expect(save.mock.calls.map(([patch]) => patch)).toEqual([{ theme: "jade" }, { accent: "site" }, { colorScheme: "site" }]);
    expect(byTestId(host, "appearance").dataset.userTheme).toBe("site");
    expect(document.documentElement.getAttribute("data-theme")).toBe("corporate");
    calls[0].reply.resolve({ ...CONFIRMED, theme: "jade" });
    calls[1].reply.resolve({ ...CONFIRMED, accent: "site" });
    calls[2].reply.resolve({ ...CONFIRMED, colorScheme: "site" });
    await settle();
    expect(save).toHaveBeenLastCalledWith({ theme: "site" });
    calls[3].reply.resolve({ ...CONFIRMED, theme: "site" });
    await settle();
    expect(byTestId(host, "appearance").dataset.userTheme).toBe("site");
    expect([document.documentElement.getAttribute("data-theme"), document.documentElement.getAttribute("data-color-scheme")]).toEqual(["corporate", "light"]);
  });
});

describe("AccountPreferenceProvider 个人外观:通用设置未到", () => {
  it("generalSettings 为 null:不改引导脚本画好的属性与 cookie;设置到了再生效", async () => {
    document.cookie = "easy-ui-appearance=jade.-.dark; path=/";
    document.documentElement.setAttribute("data-theme", "jade");
    document.documentElement.setAttribute("data-color-scheme", "dark");
    const host = await renderAppearance({ save: vi.fn(), generalSettings: null, identity: { ...IDENTITY, theme: "orange" } });
    expect([document.documentElement.getAttribute("data-theme"), document.documentElement.getAttribute("data-color-scheme")]).toEqual(["jade", "dark"]);
    expect(document.cookie).toContain("easy-ui-appearance=jade.-.dark");
    expect(byTestId(host, "appearance").dataset.theme).toBe("jade");
    await view?.rerender(<AccountPreferenceProvider identity={{ ...IDENTITY, theme: "orange" }} locale="zh-CN" save={vi.fn()} generalSettings={GENERAL}><AppearanceProbe /></AccountPreferenceProvider>);
    expect([document.documentElement.getAttribute("data-theme"), document.documentElement.getAttribute("data-color-scheme")]).toEqual(["orange", "light"]);
    expect(document.cookie).toContain("easy-ui-appearance=orange.-.light");
  });

  it("老后端(通用设置已到但没有外观字段)= 全站缺省,照常生效", async () => {
    const legacy: Record<string, unknown> = { ...GENERAL };
    for (const key of ["appearanceTheme", "appearanceAccent", "appearanceColorScheme", "appearanceLocked"]) delete legacy[key];
    document.cookie = "easy-ui-appearance=jade.-.dark; path=/";
    await renderAppearance({ save: vi.fn(), generalSettings: legacy as unknown as EnterpriseGeneralSettingsValue });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("light");
    expect(document.cookie).toContain("easy-ui-appearance=navy.-.light");
  });
});

describe("AccountPreferenceProvider 个人外观:会话未落定(新标签页)", () => {
  /** 记录 <html> 上 data-color-scheme 经历过的每个值(深 → 浅 → 深就是闪烁)。 */
  function recordSchemes() {
    const seen: string[] = [];
    const original = document.documentElement.setAttribute.bind(document.documentElement);
    const spy = vi.spyOn(document.documentElement, "setAttribute").mockImplementation((name: string, value: string) => {
      if (name === "data-color-scheme") seen.push(value);
      original(name, value);
    });
    return { seen, stop: () => spy.mockRestore() };
  }

  const tree = (pending: boolean, identity: AccountPreferenceProviderProps["identity"]) => (
    <AccountPreferenceProvider identity={identity} locale="zh-CN" save={vi.fn()} generalSettings={GENERAL} userPending={pending}><AppearanceProbe /></AccountPreferenceProvider>
  );

  it("userPending:全站外观(浅)已到也不写 <html> 与 cookie;落定后个人深色生效,全程没有浅色", async () => {
    document.cookie = "easy-ui-appearance=jade.-.dark; path=/";
    document.documentElement.setAttribute("data-theme", "jade");
    document.documentElement.setAttribute("data-color-scheme", "dark");
    const recorder = recordSchemes();
    try {
      view = await mount(tree(true, IDENTITY));
      expect([document.documentElement.getAttribute("data-theme"), document.documentElement.getAttribute("data-color-scheme")]).toEqual(["jade", "dark"]);
      expect(document.cookie).toContain("easy-ui-appearance=jade.-.dark");
      expect(byTestId(view.host, "appearance").dataset.theme).toBe("jade");
      await view.rerender(tree(false, { ...IDENTITY, theme: "jade", colorScheme: "dark" }));
      expect(document.documentElement.getAttribute("data-color-scheme")).toBe("dark");
      expect(document.cookie).toContain("easy-ui-appearance=jade.-.dark");
      expect(recorder.seen).not.toContain("light");
    } finally {
      recorder.stop();
    }
  });

  it("userPending 缺省(宿主自己管身份)= 已确认,照常写", async () => {
    document.cookie = "easy-ui-appearance=jade.-.dark; path=/";
    view = await mount(<AccountPreferenceProvider identity={IDENTITY} locale="zh-CN" save={vi.fn()} generalSettings={GENERAL}><AppearanceProbe /></AccountPreferenceProvider>);
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("light");
    expect(document.cookie).toContain("easy-ui-appearance=corporate.-.light");
  });

  it("落定时个人偏好就是跟随全站:此时才把全站外观写进 <html> 与 cookie", async () => {
    document.cookie = "easy-ui-appearance=jade.-.dark; path=/";
    view = await mount(tree(true, IDENTITY));
    expect(document.cookie).toContain("easy-ui-appearance=jade.-.dark");
    await view.rerender(tree(false, IDENTITY));
    expect(document.documentElement.getAttribute("data-theme")).toBe("corporate");
    expect(document.cookie).toContain("easy-ui-appearance=corporate.-.light");
  });
});


function AmountScaleProbe() {
  const { amountScale, setAmountScale, available } = useAmountScale();
  return <button type="button" data-test-id="amount-scale" data-value={String(amountScale)} data-available={String(available)} onClick={() => void setAmountScale(!amountScale)} />;
}

describe("AccountPreferenceProvider 万/亿换算显示", () => {
  it("身份里没有 amountScale(老后端):开、不可设置", async () => {
    view = await mount(<AccountPreferenceProvider identity={IDENTITY} locale="zh-CN" save={vi.fn()}><AmountScaleProbe /></AccountPreferenceProvider>);
    expect(byTestId(view.host, "amount-scale").dataset.value).toBe("true");
    expect(byTestId(view.host, "amount-scale").dataset.available).toBe("false");
  });

  it("身份里的 amountScale 不是布尔(脏值):按开、不可设置", async () => {
    const identity = { ...IDENTITY, amountScale: "no" as unknown as boolean };
    view = await mount(<AccountPreferenceProvider identity={identity} locale="zh-CN" save={vi.fn()}><AmountScaleProbe /></AccountPreferenceProvider>);
    expect(byTestId(view.host, "amount-scale").dataset.value).toBe("true");
    expect(byTestId(view.host, "amount-scale").dataset.available).toBe("false");
  });

  it("身份带了:可设置;关掉乐观生效,只送 { amountScale: false }", async () => {
    const save = vi.fn(() => deferred().promise);
    view = await mount(<AccountPreferenceProvider identity={{ ...IDENTITY, amountScale: true }} locale="zh-CN" save={save}><AmountScaleProbe /></AccountPreferenceProvider>);
    expect(byTestId(view.host, "amount-scale").dataset.available).toBe("true");
    await click(byTestId(view.host, "amount-scale"));
    expect(byTestId(view.host, "amount-scale").dataset.value).toBe("false");
    expect(save).toHaveBeenCalledWith({ amountScale: false });
  });
});

function WeightScaleProbe() {
  const { weightScale, setWeightScale, available } = useWeightScale();
  return <button type="button" data-test-id="weight-scale" data-value={String(weightScale)} data-available={String(available)} onClick={() => void setWeightScale(!weightScale)} />;
}

describe("AccountPreferenceProvider 重量换算显示", () => {
  it("身份里没有 weightScale(老后端):开、不可设置", async () => {
    view = await mount(<AccountPreferenceProvider identity={IDENTITY} locale="zh-CN" save={vi.fn()}><WeightScaleProbe /></AccountPreferenceProvider>);
    expect(byTestId(view.host, "weight-scale").dataset.value).toBe("true");
    expect(byTestId(view.host, "weight-scale").dataset.available).toBe("false");
  });

  it("身份里的 weightScale 不是布尔(脏值):按开、不可设置", async () => {
    const identity = { ...IDENTITY, weightScale: "no" as unknown as boolean };
    view = await mount(<AccountPreferenceProvider identity={identity} locale="zh-CN" save={vi.fn()}><WeightScaleProbe /></AccountPreferenceProvider>);
    expect(byTestId(view.host, "weight-scale").dataset.value).toBe("true");
    expect(byTestId(view.host, "weight-scale").dataset.available).toBe("false");
  });

  it("身份带了:可设置;关掉乐观生效,只送 { weightScale: false },万/亿换算不受影响", async () => {
    const save = vi.fn(() => deferred().promise);
    view = await mount(
      <AccountPreferenceProvider identity={{ ...IDENTITY, weightScale: true, amountScale: true }} locale="zh-CN" save={save}>
        <WeightScaleProbe />
        <AmountScaleProbe />
      </AccountPreferenceProvider>,
    );
    expect(byTestId(view.host, "weight-scale").dataset.available).toBe("true");
    await click(byTestId(view.host, "weight-scale"));
    expect(byTestId(view.host, "weight-scale").dataset.value).toBe("false");
    expect(byTestId(view.host, "amount-scale").dataset.value).toBe("true");
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ weightScale: false });
  });
});
