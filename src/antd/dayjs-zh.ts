import dayjs from "dayjs";
import zh from "dayjs/locale/zh";
import zhCn from "dayjs/locale/zh-cn";

/**
 * 把中文 dayjs 语言注册到库所用的 dayjs 实例上(只登记,不切换全局语言:SSR 同时服务中英文请求)。
 *
 * 用「取值导入 + 显式调用」而不是 `import "dayjs/locale/zh-cn"` 这种纯副作用导入:宿主在
 * `experimental.optimizePackageImports` 里列了 `dayjs` 时,Next(turbopack)会把纯副作用的语言导入编译成空语句,
 * `dayjs.Ls["zh-cn"]` 缺失,日期面板的月份 / 星期就退回英文(Oct / Su Mo Tu)。调用方在模块顶层调用一次即可,可重复调用。
 */
export function registerDayjsZh(): void {
  if (dayjs.Ls.zh && dayjs.Ls["zh-cn"]) return;
  // rc-picker 1.11 的 parseLocale 把 zh_CN 映射到 "zh-cn";未登记的名字才退到 "zh",两份都登记。
  dayjs.locale(zh, undefined, true);
  dayjs.locale(zhCn, undefined, true);
}
