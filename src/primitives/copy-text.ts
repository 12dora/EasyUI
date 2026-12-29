/**
 * 复制文本到剪贴板: 优先 `navigator.clipboard`, 不可用或被拒(钉钉 WebView、非安全上下文)
 * 时退回隐藏 textarea + `execCommand("copy")`。成功返回 true。
 */
function legacyCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  // 移出视口而非 display:none —— 后者无法被选中。
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  try {
    area.select();
    return typeof document.execCommand === "function" && document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

export async function copyText(text: string): Promise<boolean> {
  const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // 落到下面的兼容路径。
    }
  }
  return legacyCopy(text);
}
