import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * 陈列站:页面用与宿主相同的导入路径(`@easy-enterprise/ui`、`/antd`、`/table` …),
 * 经 workspace 包的 `exports` 直接解析到仓库 `src/`,改源码即热更新。
 */
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    // 组件库与陈列站必须共用同一份 React / antd,否则 hooks 与 ConfigProvider 上下文会断开。
    dedupe: ["react", "react-dom", "antd"],
  },
  optimizeDeps: {
    // 不预打包组件库源码,否则改 src 不会热更新。
    exclude: ["@easy-enterprise/ui"],
  },
  server: {
    host: "127.0.0.1",
    port: 5177,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 5177,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
