// 宿主 shell 测试允许按安装后的源文件 mock 的模块(包根相对路径,不带扩展名)。
//
// AppShell 在包内用相对路径装配 Sidebar / MobileNav / Topbar,入口级 mock 拦不到;load-order 的空闲调度与
// nav-intent-context 的意图通道要在测试里同步化。这几处之外一律走公共入口(package.json#exports)。
// easyui-check-test-lint 的 deep-import 与 easyui-doctor 的 legacy-test-mocks 共用这一份名单,两边口径一致。
export const SHELL_MOCK_SEAMS = Object.freeze([
  "src/shell/Sidebar",
  "src/shell/MobileNav",
  "src/shell/Topbar",
  "src/shell/nav-intent-context",
  "src/enterprise/shell-session/load-order",
]);

const PACKAGE_PREFIX = "@easy-enterprise/ui/";
const SOURCE_EXTENSION = /\.(?:tsx?|m?js|jsx)$/;

/**
 * 说明符里 `@easy-enterprise/ui/` 之后的包内路径;不指向本包返回 null。
 * 兼容 `@easy-enterprise/ui/src/x` 与 `../node_modules/@easy-enterprise/ui/src/x` 两种写法。
 */
export function packageSubpath(specifier) {
  const index = specifier.lastIndexOf(PACKAGE_PREFIX);
  if (index < 0) return null;
  if (index > 0 && !specifier.slice(0, index).endsWith("node_modules/")) return null;
  return specifier.slice(index + PACKAGE_PREFIX.length);
}

/** 说明符是否指向名单里的 shell 接缝(扩展名可写可不写)。 */
export function isShellMockSeam(specifier) {
  const subpath = packageSubpath(specifier);
  return subpath !== null && SHELL_MOCK_SEAMS.includes(subpath.replace(SOURCE_EXTENSION, ""));
}

/** 名单的人读形式(doctor 修复提示里引用)。 */
export function describeShellMockSeams() {
  return SHELL_MOCK_SEAMS.join("、");
}
