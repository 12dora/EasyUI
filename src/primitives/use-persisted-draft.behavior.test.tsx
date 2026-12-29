// @vitest-environment happy-dom
/**
 * User risk: WebView 被杀后填了一半的表单没了;或者反过来 —— 草稿被「恢复提示还没点」就覆盖掉、
 * 丢弃后又被写回、存储坏了把表单带崩。断言的都是存储里的结果与 `restored`,不看内部状态。
 */
import { act, StrictMode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import {
  usePersistedDraft,
  type PersistedDraft,
  type PersistedDraftStorage,
  type UsePersistedDraftOptions,
} from "./use-persisted-draft";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Form {
  title: string;
}

const KEY = "draft.test";
let view: MountedView | null = null;
let out: PersistedDraft<Form> | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  out = null;
});

function memoryStorage(initial: Record<string, string> = {}): PersistedDraftStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const envelope = (form: Form, v = 1) => JSON.stringify({ v, d: JSON.stringify(form) });

function Probe(props: UsePersistedDraftOptions<Form>) {
  out = usePersistedDraft(props);
  return null;
}

const draft = () => out as PersistedDraft<Form>;

describe("usePersistedDraft", () => {
  it("storage 为 null:不抛、不读不写,restored 为 null", async () => {
    view = await mount(<Probe storageKey={KEY} value={{ title: "a" }} storage={null} />);
    expect(draft().restored).toBeNull();
    expect(() => draft().discard()).not.toThrow();
    expect(() => draft().clear()).not.toThrow();
  });

  it("值变化写入存储;重新挂载读回 restored", async () => {
    const storage = memoryStorage();
    view = await mount(<Probe storageKey={KEY} value={{ title: "a" }} storage={storage} />);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "ab" }} storage={storage} />);
    expect(storage.data.get(KEY)).toBe(envelope({ title: "ab" }));

    await view.unmount();
    view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    expect(draft().restored).toEqual({ title: "ab" });
  });

  it("value 首帧为 undefined(如 Form.useWatch):不覆盖待恢复草稿,第一个真实值才作为快照", async () => {
    const storage = memoryStorage({ [KEY]: envelope({ title: "上次" }) });
    view = await mount(<Probe storageKey={KEY} value={undefined} storage={storage} />);
    expect(draft().restored).toBeNull();
    expect(storage.data.get(KEY)).toBe(envelope({ title: "上次" }));

    await view.rerender(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    expect(draft().restored).toEqual({ title: "上次" });
    expect(storage.data.get(KEY)).toBe(envelope({ title: "上次" }));

    await view.rerender(<Probe storageKey={KEY} value={{ title: "新" }} storage={storage} />);
    expect(storage.data.get(KEY)).toBe(envelope({ title: "新" }));
  });

  it("value 一直是 undefined:不写入存储", async () => {
    const storage = memoryStorage();
    view = await mount(<Probe storageKey={KEY} value={undefined} storage={storage} />);
    expect(storage.data.size).toBe(0);
  });

  it("有待决草稿时,初始(未改动)的值不会覆盖它", async () => {
    const storage = memoryStorage({ [KEY]: envelope({ title: "上次" }) });
    view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    expect(draft().restored).toEqual({ title: "上次" });
    expect(storage.data.get(KEY)).toBe(envelope({ title: "上次" }));

    await view.rerender(<Probe storageKey={KEY} value={{ title: "上次+新" }} storage={storage} />);
    expect(storage.data.get(KEY)).toBe(envelope({ title: "上次+新" }));
  });

  it("无草稿时,没动过的初始值不写入:下次进入不会冒出空草稿提示", async () => {
    const storage = memoryStorage();
    view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    expect(storage.data.size).toBe(0);
    await view.unmount();
    view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    expect(draft().restored).toBeNull();

    await view.rerender(<Probe storageKey={KEY} value={{ title: "改了" }} storage={storage} />);
    expect(storage.data.get(KEY)).toBe(envelope({ title: "改了" }));
  });

});

describe("usePersistedDraft 恢复门控与版本", () => {
  it("待决草稿期间,值停留在初始快照(即便 shouldPersist 为假)不会动存储", async () => {
    const storage = memoryStorage({ [KEY]: envelope({ title: "上次" }) });
    const persist = (form: Form) => form.title !== "";
    const at = (title: string) => <Probe storageKey={KEY} value={{ title }} storage={storage} shouldPersist={persist} />;
    view = await mount(at(""));
    await view.rerender(at(""));
    expect(storage.data.get(KEY)).toBe(envelope({ title: "上次" }));
  });

  it("enabled 由假变真(异步默认值到达):以那一刻的值为基线,默认值本身不被存成草稿", async () => {
    const storage = memoryStorage();
    const at = (title: string, enabled: boolean) => (
      <Probe storageKey={KEY} value={{ title }} storage={storage} enabled={enabled} />
    );
    view = await mount(at("", false));
    await view.rerender(at("默认值", false));
    await view.rerender(at("默认值", true));
    expect(storage.data.size).toBe(0);
    await view.rerender(at("默认值+改", true));
    expect(storage.data.get(KEY)).toBe(envelope({ title: "默认值+改" }));
  });

  it("坏 JSON / 非对象 / 版本不符:restored 为 null,损坏的记录被清掉", async () => {
    for (const raw of ["{oops", JSON.stringify({ v: 1, d: "42" }), envelope({ title: "旧" }, 1)]) {
      const storage = memoryStorage({ [KEY]: raw });
      const version = raw === envelope({ title: "旧" }, 1) ? 2 : 1;
      view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} version={version} shouldPersist={() => false} />);
      expect(draft().restored).toBeNull();
      expect(storage.data.has(KEY)).toBe(false);
      await view.unmount();
      view = null;
    }
  });

});

describe("usePersistedDraft 丢弃与清除", () => {
  it("shouldPersist 为假:删除已存的键", async () => {
    const storage = memoryStorage();
    const persist = (form: Form) => form.title !== "";
    view = await mount(<Probe storageKey={KEY} value={{ title: "x" }} storage={storage} shouldPersist={persist} />);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "a" }} storage={storage} shouldPersist={persist} />);
    expect(storage.data.has(KEY)).toBe(true);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} shouldPersist={persist} />);
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("discard:清存储、restored 置空,同一个值再渲染也不写回", async () => {
    const storage = memoryStorage({ [KEY]: envelope({ title: "上次" }) });
    view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    const { discard } = draft();
    await view.rerender(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    await act(async () => discard());
    await view.rerender(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} />);
    expect(draft().restored).toBeNull();
    expect(storage.data.has(KEY)).toBe(false);
  });

  it("clear:只清存储;值不变不重写,值再变才写", async () => {
    const storage = memoryStorage();
    view = await mount(<Probe storageKey={KEY} value={{ title: "a" }} storage={storage} />);
    draft().clear();
    await view.rerender(<Probe storageKey={KEY} value={{ title: "a" }} storage={storage} />);
    expect(storage.data.has(KEY)).toBe(false);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "b" }} storage={storage} />);
    expect(storage.data.get(KEY)).toBe(envelope({ title: "b" }));
  });

  it("enabled=false:不读也不写", async () => {
    const storage = memoryStorage({ [KEY]: envelope({ title: "上次" }) });
    view = await mount(<Probe storageKey={KEY} value={{ title: "新" }} storage={storage} enabled={false} />);
    expect(draft().restored).toBeNull();
    expect(storage.data.get(KEY)).toBe(envelope({ title: "上次" }));
  });

});

describe("usePersistedDraft 存储失败与自定义序列化", () => {
  it("存储读写都抛错:静默跳过,不带崩表单", async () => {
    const broken: PersistedDraftStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    view = await mount(<Probe storageKey={KEY} value={{ title: "a" }} storage={broken} />);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "b" }} storage={broken} />);
    expect(draft().restored).toBeNull();
    expect(() => draft().discard()).not.toThrow();
  });

  it("自定义 serialize / parse;serialize 抛错视为写入失败", async () => {
    const storage = memoryStorage();
    const serialize = (form: Form) => {
      if (form.title === "boom") throw new Error("x");
      return form.title;
    };
    const parse = (raw: string): Form => ({ title: raw });
    view = await mount(<Probe storageKey={KEY} value={{ title: "z" }} storage={storage} serialize={serialize} parse={parse} />);
    await view.rerender(<Probe storageKey={KEY} value={{ title: "a" }} storage={storage} serialize={serialize} parse={parse} />);
    expect(storage.data.get(KEY)).toBe(JSON.stringify({ v: 1, d: "a" }));
    await view.rerender(<Probe storageKey={KEY} value={{ title: "boom" }} storage={storage} serialize={serialize} parse={parse} />);
    expect(storage.data.get(KEY)).toBe(JSON.stringify({ v: 1, d: "a" }));
    await view.unmount();
    view = await mount(<Probe storageKey={KEY} value={{ title: "" }} storage={storage} serialize={serialize} parse={parse} />);
    expect(draft().restored).toEqual({ title: "a" });
  });

  it("StrictMode 重放 effect 不会把初始值当成上次草稿读回来", async () => {
    const storage = memoryStorage();
    view = await mount(
      <StrictMode>
        <Probe storageKey={KEY} value={{ title: "" }} storage={storage} />
      </StrictMode>,
    );
    expect(draft().restored).toBeNull();
  });
});
