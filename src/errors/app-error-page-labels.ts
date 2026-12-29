/**
 * 错误页(`AppErrorPage`)的默认文案(zh-CN / en 键一致):每种错误一个标题加一句说明,外加操作与错误编号的名称。
 */
import type { BilingualLabels } from "../label-locale";
import type { AppErrorKind } from "../primitives/app-error-state";

export interface AppErrorPageLabels {
  kinds: Record<AppErrorKind, { title: string; description: string }>;
  back: string;
  home: string;
  retry: string;
  requestId: string;
}

export const APP_ERROR_PAGE_LABEL_CATALOG: BilingualLabels<AppErrorPageLabels> = {
  name: "app-error-page",
  "zh-CN": {
    kinds: {
      notFound: { title: "页面不存在", description: "地址有误，或该页面已移除" },
      unexpected: { title: "页面遇到问题", description: "请刷新或稍后重试" },
      forbidden: { title: "无访问权限", description: "请联系管理员开通权限" },
      auth: { title: "登录已失效", description: "请重新登录" },
      resourceUnavailable: { title: "服务暂不可用", description: "请稍后重试" },
      unreachable: { title: "无法连接服务器", description: "请检查网络后重试" },
    },
    back: "返回上一页",
    home: "返回首页",
    retry: "重试",
    requestId: "错误编号",
  },
  en: {
    kinds: {
      notFound: { title: "Page not found", description: "The address is incorrect or the page has been removed." },
      unexpected: { title: "Something went wrong", description: "Refresh the page or try again later." },
      forbidden: { title: "Access denied", description: "Ask your administrator for access." },
      auth: { title: "Session expired", description: "Sign in again to continue." },
      resourceUnavailable: { title: "Service unavailable", description: "Try again later." },
      unreachable: { title: "Unable to reach the server", description: "Check your network connection and try again." },
    },
    back: "Go back",
    home: "Go to home",
    retry: "Try again",
    requestId: "Reference",
  },
};
