"use client";

import { Component, type ReactNode } from "react";

/**
 * lazyPart 专用的加载失败边界(内部模块,不导出到入口):只接住 `shouldCatch` 认可的错误,其余在 render 中原样重抛;
 * `resetKey` 变化(用户重试换了部件)时从失败态复位。上报交给调用方的 `onCaught`,以便按部件去重。
 */
interface LazyPartBoundaryProps {
  fallback: ReactNode;
  resetKey: unknown;
  shouldCatch: (error: unknown) => boolean;
  onCaught: (error: unknown, componentStack: string | undefined) => void;
  children: ReactNode;
}

interface LazyPartBoundaryState {
  failed: boolean;
  thrown: unknown;
}

const CLEAN: LazyPartBoundaryState = { failed: false, thrown: null };

export class LazyPartBoundary extends Component<LazyPartBoundaryProps, LazyPartBoundaryState> {
  state: LazyPartBoundaryState = CLEAN;

  static getDerivedStateFromError(thrown: unknown): LazyPartBoundaryState {
    return { failed: true, thrown };
  }

  componentDidCatch(thrown: unknown, info: { componentStack?: string | null }): void {
    if (!this.props.shouldCatch(thrown)) return;
    try {
      this.props.onCaught(thrown, info.componentStack ?? undefined);
    } catch {
      // 宿主回调(onFailure)出错不能让边界自己再崩
    }
  }

  componentDidUpdate(prevProps: LazyPartBoundaryProps, prevState: LazyPartBoundaryState): void {
    // 仅当上一轮就已处于失败态才按 key 复位,出错的同一次提交不会把自己立刻清掉
    if (prevState.failed && this.state.failed && !Object.is(prevProps.resetKey, this.props.resetKey)) this.setState(CLEAN);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (!this.props.shouldCatch(this.state.thrown)) throw this.state.thrown;
    return this.props.fallback;
  }
}
