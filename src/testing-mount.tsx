import { act, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

/** `mount` 的可选项。 */
export interface MountOptions {
  /** 包在被测节点外面的组件(Provider 链等);`rerender` 的新节点同样会被它包住。 */
  wrapper?: ComponentType<{ children: ReactNode }>;
}

/** `mount` 的返回:宿主元素、React 根,以及 act 包住的重渲染与卸载。 */
export interface MountedView {
  /** 挂在 `document.body` 下的容器;`unmount()` 后从 body 移除。 */
  host: HTMLDivElement;
  root: Root;
  /** 以新节点重渲染并等 act 排空。 */
  rerender(node: ReactNode): Promise<void>;
  /** 卸载并移除容器;重复调用无副作用。 */
  unmount(): Promise<void>;
}

const mounted = new Set<MountedView>();

/** 测试环境里 React 的 act 需要这个标记,否则每次 act 都告警;已显式设置(含 false)的不覆盖。 */
function enableActEnvironment(): void {
  const scope = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  scope.IS_REACT_ACT_ENVIRONMENT ??= true;
}

/**
 * 把节点挂到 `document.body` 下新建的容器里(需要 DOM 环境:happy-dom / jsdom),渲染在 act 内完成并排空。
 * 取代每个测试文件自抄的 `createRoot` + `act` 外壳。
 *
 * 清理:每个用例结束要卸载,否则容器与副作用串到下一个用例。单个视图 `await view.unmount()`;
 * 用例里挂了不止一个、或不想记变量时,在 `afterEach` 里调 `cleanup()`。本模块不替宿主注册全局 `afterEach`。
 */
export async function mount(node: ReactNode, options: MountOptions = {}): Promise<MountedView> {
  enableActEnvironment();
  const Wrapper = options.wrapper;
  const wrap = (child: ReactNode): ReactNode => (Wrapper ? <Wrapper>{child}</Wrapper> : child);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  let live = true;
  const view: MountedView = {
    host,
    root,
    async rerender(next) {
      await act(async () => root.render(wrap(next)));
    },
    async unmount() {
      if (!live) return;
      live = false;
      mounted.delete(view);
      try {
        await act(async () => root.unmount());
      } finally {
        host.remove();
      }
    },
  };
  mounted.add(view);
  try {
    await act(async () => root.render(wrap(node)));
  } catch (error) {
    // 首次渲染抛错时调用方拿不到 view,这里清掉容器与登记再原样抛出;清理自身的错误不盖掉渲染错误。
    await view.unmount().catch(() => undefined);
    throw error;
  }
  return view;
}

/**
 * 卸载所有还挂着的 `mount` 视图;放在 `afterEach`。每个视图各自隔离:某个卸载抛错不影响其余视图被清掉,
 * 全部处理完再抛出(一个错误原样抛,多个包成 `AggregateError`)。
 */
export async function cleanup(): Promise<void> {
  const errors: unknown[] = [];
  for (const view of Array.from(mounted)) {
    try {
      await view.unmount();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, `${errors.length} 个视图卸载失败`);
}

/**
 * 排空 React 的待处理更新:`turns` 轮 `await act(async () => {})`,只走微任务,不等任何真实定时器,
 * 所以在 `vi.useFakeTimers()` 下也不会挂住。用它替代 `await settle(10)` 这类真实 `setTimeout` 等待;
 * 要等定时器触发的更新,用 `vi.advanceTimersByTimeAsync(ms)`(假时钟)而不是真等。
 */
export async function flush(turns = 1): Promise<void> {
  enableActEnvironment();
  for (let turn = 0; turn < turns; turn += 1) await act(async () => {});
}
