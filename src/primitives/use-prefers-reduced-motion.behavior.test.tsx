// @vitest-environment happy-dom
/**
 * 用户风险:系统「减少动态」中途切换后部分组件仍在动,或几十个组件各挂一个媒体查询监听。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";
import { useMediaQuery } from "./use-media-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as Record<string, unknown>).matchMedia;
});

function installMedia() {
  const handlers = new Set<() => void>();
  const state = { matches: false };
  const add = vi.fn((_type: string, handler: () => void) => handlers.add(handler));
  const remove = vi.fn((_type: string, handler: () => void) => handlers.delete(handler));
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return state.matches;
      },
      media: query,
      addEventListener: add,
      removeEventListener: remove,
    }),
  });
  return {
    add,
    remove,
    handlers,
    async set(matches: boolean) {
      state.matches = matches;
      await act(async () => handlers.forEach((handler) => handler()));
    },
  };
}

function Probe() {
  return <output data-part="reduced">{String(usePrefersReducedMotion())}</output>;
}

const texts = (host: HTMLElement) => Array.from(host.querySelectorAll('[data-part="reduced"]'), (node) => node.textContent);

describe("usePrefersReducedMotion", () => {
  it("many callers share one change listener and all follow the media query", async () => {
    const media = installMedia();
    view = await mount(
      <>
        {Array.from({ length: 12 }, (_, index) => (
          <Probe key={index} />
        ))}
      </>,
    );
    expect(media.add).toHaveBeenCalledTimes(1);
    expect(media.handlers.size).toBe(1);
    expect(new Set(texts(view.host))).toEqual(new Set(["false"]));
    await media.set(true);
    expect(new Set(texts(view.host))).toEqual(new Set(["true"]));
  });

  it("removes the listener with the last caller and re-attaches for a later one", async () => {
    const media = installMedia();
    view = await mount(<Probe />);
    await view.unmount();
    view = null;
    expect(media.remove).toHaveBeenCalledTimes(1);
    expect(media.handlers.size).toBe(0);
    view = await mount(<Probe />);
    expect(media.add).toHaveBeenCalledTimes(2);
    expect(media.handlers.size).toBe(1);
  });

  it("shares the store with useMediaQuery for the same query string", async () => {
    const media = installMedia();
    function Both() {
      return <output data-part="reduced">{`${usePrefersReducedMotion()}/${useMediaQuery("(prefers-reduced-motion: reduce)")}`}</output>;
    }
    view = await mount(
      <>
        <Probe />
        <Both />
      </>,
    );
    expect(media.add).toHaveBeenCalledTimes(1);
    expect(texts(view.host)).toEqual(["false", "false/false"]);
    await media.set(true);
    expect(texts(view.host)).toEqual(["true", "true/true"]);
  });

  it("keeps working when matchMedia is unavailable", async () => {
    delete (window as unknown as Record<string, unknown>).matchMedia;
    view = await mount(<Probe />);
    expect(texts(view.host)).toEqual(["false"]);
  });
});
