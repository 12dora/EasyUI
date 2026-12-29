"use client";

import { useRef, useState } from "react";
import { Button } from "@easy-enterprise/ui";
import { Breadcrumb, Carousel, QrCode, type QrCodeHandle, type QrCodeStatus } from "@easy-enterprise/ui/antd";

import { Demo, StateGrid, Variant } from "../demo";

/* misc-widgets 页的二维码 / 面包屑 / 轮播分区(QrCode、Breadcrumb、Carousel)。 */

const CRUMBS = [
  { key: "home", title: "首页", href: "#/misc-widgets" },
  { key: "org", title: "组织架构", href: "#/misc-widgets" },
  { key: "dept", title: "研发中心", href: "#/misc-widgets" },
  { key: "team", title: "平台组", href: "#/misc-widgets" },
  { key: "member", title: "张三" },
];

const SLIDES = ["本周待办 12 项", "审批平均耗时 3.2 小时", "系统将于周六 22:00 维护"].map((text, i) => ({
  key: `s${i}`,
  content: <div className="flex h-32 items-center justify-center rounded-lg bg-paper-deep text-body text-ink">{text}</div>,
}));

function QrDemo() {
  const qr = useRef<QrCodeHandle>(null);
  const [status, setStatus] = useState<QrCodeStatus>("expired");
  return (
    <StateGrid columns={3}>
      <Variant label="默认">
        <div className="flex flex-col items-start gap-2">
          <QrCode ref={qr} value="https://example.com/invite/123" aria-label="扫码加入团队" testId="misc-qr" />
          <Button size="sm" variant="ghost" onClick={() => void qr.current?.download("invite")}>下载 PNG</Button>
        </div>
      </Variant>
      <Variant label="过期可刷新">
        <QrCode value="https://example.com/login/abc" status={status} onRefresh={() => setStatus("active")} aria-label="扫码登录" testId="misc-qr-expired" />
      </Variant>
      <Variant label="已扫描">
        <QrCode value="https://example.com/login/abc" status="scanned" aria-label="扫码登录" />
      </Variant>
    </StateGrid>
  );
}

export function MiscDisplaySection() {
  return (
    <>
      <Demo title="二维码">
        <QrDemo />
      </Demo>
      <Demo title="面包屑">
        <Breadcrumb items={CRUMBS} testId="misc-breadcrumb" />
      </Demo>
      <Demo title="轮播" description="支持自动播放，悬停、聚焦或减弱动效时暂停。">
        <Carousel slides={SLIDES} autoplay testId="misc-carousel" />
      </Demo>
    </>
  );
}
