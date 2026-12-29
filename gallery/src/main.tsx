import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./gallery.css";
import { App } from "./App";

/**
 * 分包抓取失败时整页重载(同一个失败原因只重载一次)。主机网络配置变化(容器起停增删网卡)时 Chromium 以 `ERR_NETWORK_CHANGED`
 * 掐断在途请求,动态 import 失败;浏览器把失败的模块抓取记在模块表里,同一地址再 import 仍失败,只有重载文档能重取。
 * Vite 对页面分包与其依赖的抓取失败都发 `vite:preloadError`。按失败原因(带分包地址)记在 sessionStorage,
 * 真坏的分包不会无限重载(第二次就显示「页面加载失败」)。
 */
const PRELOAD_RELOADED_KEY = "gallery.preload-reloaded";
window.addEventListener("vite:preloadError", (event) => {
  const payload = (event as Event & { payload?: unknown }).payload;
  const reason = payload instanceof Error ? payload.message : String(payload);
  const reloaded: string[] = JSON.parse(sessionStorage.getItem(PRELOAD_RELOADED_KEY) ?? "[]");
  if (reloaded.includes(reason)) return;
  sessionStorage.setItem(PRELOAD_RELOADED_KEY, JSON.stringify([...reloaded, reason]));
  event.preventDefault();
  window.location.reload();
});

const container = document.getElementById("root");
if (!container) throw new Error("gallery: #root not found");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
