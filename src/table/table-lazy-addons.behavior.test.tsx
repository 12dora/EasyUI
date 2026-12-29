// @vitest-environment happy-dom
/**
 * 用户风险:列设置改成按需分包后,分包慢 / 加载失败时按钮是死控件:点了没反应、焦点被换节点丢掉、失败后无法重试;
 * 或首帧按钮位空着、揭示时版面跳动。没开列设置的表格却仍要下载这套代码。
 * 入口要与真按钮同外观,把加载期间的点击记下并在到达后打开,持有焦点时交给真按钮,失败后点击即重试。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, type ComponentType } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { ClientTableBaseProps } from "./client-table";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "a", name: "甲" },
  { id: "b", name: "乙" },
];
const COLUMNS = [{ title: "名称", dataIndex: "name", key: "name" }];

// 列设置分包:`chunk.gate` 未放行前 import 一直挂起(慢网);`chunk.fail` 为真时 import 失败(chunk 404)。
const chunk = vi.hoisted(() => ({ gate: Promise.resolve(), fail: false }));

/** 每个用例一份全新的模块:lazyPart 的失败 / 重试计数不跨用例。 */
async function loadTable(): Promise<ComponentType<ClientTableBaseProps<Row>>> {
  vi.resetModules();
  vi.doMock("./column-settings-handoff", async () => {
    await chunk.gate;
    if (chunk.fail) throw new Error("chunk 404");
    return vi.importActual<typeof import("./column-settings-handoff")>("./column-settings-handoff");
  });
  const module = await import("./client-table");
  return module.ClientTable as ComponentType<ClientTableBaseProps<Row>>;
}

let view: MountedView | null = null;
let release: () => void = () => undefined;

beforeEach(() => {
  chunk.fail = false;
  chunk.gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.doUnmock("./column-settings-handoff");
  document.body.innerHTML = "";
});

// 每个用例都 resetModules 并重新转换 client-table:整套门禁并发跑时单个用例可达数秒,等待与用例超时都按时长放宽。
vi.setConfig({ testTimeout: 60_000 });

/** 预热一次模块转换(之后 resetModules 只重新求值,不再从头转换)。 */
beforeAll(async () => {
  await import("./client-table");
  await import("./column-settings-handoff");
}, 60_000);

/** 等条件成立:按时长(不按次数)等,机器负载高时不误判。 */
async function until(condition: () => boolean, timeout = 30_000): Promise<void> {
  const deadline = Date.now() + timeout;
  while (!condition() && Date.now() < deadline) await settle(20);
}

async function render(): Promise<HTMLElement> {
  const Table = await loadTable();
  view = await mount(<Table testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} pagination={false} locale="zh-CN" columnSettings />);
  return view.host;
}

const trigger = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-test-id='t-column-settings']");
const pending = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-test-id='t-column-settings'][data-state='loading']");
const failed = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-test-id='t-column-settings'][data-state='failed']");
const panel = () => document.querySelector("[data-test-id='t-column-settings-panel']");
const loaded = (host: HTMLElement) => trigger(host) !== null && !trigger(host)!.hasAttribute("data-state");

describe("列设置按需加载 · 加载中", () => {
  it("没开列设置的表格不引用列设置分包(只查值导入)", () => {
    const source = (file: string) => readFileSync(join(__dirname, file), "utf8");
    for (const file of ["client-table.tsx", "data-table.tsx", "data-table-shell.tsx", "table-column-layout.tsx"]) {
      expect(source(file)).not.toMatch(/^import (?!type )[^;]*from "\.\/column-settings(-handoff)?";/m);
    }
    expect(source("column-settings-lazy.tsx")).toContain('import("./column-settings-handoff")');
  });

  it("入口与真按钮同外观;加载期间点击,到达后自动打开浮层;工具条不重挂", async () => {
    const host = await render();
    const toolbar = host.querySelector("[data-test-id='t-toolbar']");
    const entry = pending(host)!;
    expect(entry.textContent).toBe("列设置");
    const className = entry.className;
    await act(async () => entry.click());
    expect(panel()).toBeNull();
    release();
    await until(() => panel() !== null);
    expect(panel()).not.toBeNull();
    expect(loaded(host)).toBe(true);
    expect(trigger(host)!.className).toBe(className);
    expect(host.querySelector("[data-test-id='t-toolbar']")).toBe(toolbar);
  });

  it("键盘激活(聚焦后 Enter / 空格 = click):到达后打开,焦点不丢到 body", async () => {
    const host = await render();
    const entry = pending(host)!;
    await act(async () => entry.focus());
    await act(async () => entry.click());
    release();
    await until(() => panel() !== null);
    expect(panel()).not.toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("只持有焦点:到达后不打开,焦点交给真按钮", async () => {
    const host = await render();
    const entry = pending(host)!;
    await act(async () => entry.focus());
    release();
    await until(() => loaded(host));
    expect(panel()).toBeNull();
    expect(trigger(host)).not.toBe(entry);
    expect(document.activeElement).toBe(trigger(host));
  });

  it("没有交互时不打开、也不抢焦点", async () => {
    const host = await render();
    release();
    await until(() => loaded(host));
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("列设置按需加载 · 移除后再挂上", () => {
  it("加载期间点过、随后按钮被移除:再挂上时不自己打开、不抢焦点", async () => {
    const Table = await loadTable();
    const node = (columnSettings: boolean) => <Table testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} pagination={false} locale="zh-CN" columnSettings={columnSettings} />;
    view = await mount(node(true));
    const entry = pending(view.host)!;
    await act(async () => entry.focus());
    await act(async () => entry.click());
    await view.rerender(node(false));
    expect(trigger(view.host)).toBeNull();
    release();
    await view.rerender(node(true));
    const host = view.host;
    await until(() => loaded(host));
    await settle(30);
    expect(loaded(host)).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("列设置按需加载 · 加载失败", () => {
  it("失败后入口是可点的重试入口(同盒子、同文字),点击重试成功后打开浮层", async () => {
    chunk.fail = true;
    release();
    const host = await render();
    await until(() => failed(host) !== null);
    const retry = failed(host)!;
    expect(retry.textContent).toBe("列设置");
    chunk.fail = false;
    await act(async () => retry.click());
    await until(() => panel() !== null);
    expect(failed(host)).toBeNull();
    expect(panel()).not.toBeNull();
  });

  it("重试仍失败:回到失败入口,焦点留在入口上", async () => {
    chunk.fail = true;
    release();
    const host = await render();
    await until(() => failed(host) !== null);
    const retry = failed(host)!;
    await act(async () => retry.focus());
    await act(async () => retry.click());
    await settle(30);
    const next = failed(host);
    expect(next).not.toBeNull();
    expect(document.activeElement).toBe(next);
  });
});
