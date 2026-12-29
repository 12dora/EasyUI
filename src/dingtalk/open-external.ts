/**
 * 「在浏览器打开」:钉钉 WebView 里 `window.print` / blob 下载不可靠,签名 PDF 等交给系统浏览器。
 */
import { isInDingTalk } from "./jsapi";

/** 解析并校验:相对地址按当前页补全,只放行 http(s);`javascript:` / `data:` 等一律拒绝。 */
function parseExternalUrl(url: string): URL {
  const base = typeof location === "undefined" ? undefined : location.href;
  let parsed: URL;
  try {
    parsed = new URL(url, base);
  } catch {
    throw new TypeError(`Invalid URL: ${url}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new TypeError(`Only http(s) URLs can be opened externally: ${parsed.protocol}`);
  }
  return parsed;
}

/**
 * 钉钉客户端内打开外部链接的协议地址。`url` 必须是 http(s)(相对地址按当前页补全),否则抛 `TypeError`。
 * `pc_slide=false` 让 PC 客户端用系统浏览器而非侧边栏;手机端会在钉钉自带的浏览器容器里打开。
 */
export function dingTalkExternalBrowserHref(url: string): string {
  return `dingtalk://dingtalkclient/page/link?url=${encodeURIComponent(parseExternalUrl(url).href)}&pc_slide=false`;
}

/** 钉钉内转协议地址跳出;其它环境新开标签页,被拦截时退回当前页跳转。非 http(s) 地址抛 `TypeError`。 */
export function openExternalBrowser(url: string, options: { userAgent?: string } = {}): void {
  const target = parseExternalUrl(url).href;
  if (isInDingTalk(options.userAgent)) {
    window.location.assign(dingTalkExternalBrowserHref(target));
    return;
  }
  // 不能在 features 里写 noopener:那样 window.open 恒返回 null,无法区分「被拦截」。
  const opened = window.open(target, "_blank");
  if (opened) opened.opener = null;
  else window.location.assign(target);
}
