// `easyui-doctor --suggest` 的数据层检测器:useAsyncData 旧写法、手写的 async-data / 壳会话分叉。
// 都是语法检测,只给建议;标识符名(useAsyncData 等)是库自己的公共 API,不是某个宿主的命名。
import { calleeName, finding, findNode, importsFromLibrary, isLibraryModule, propertyNameOf, topLevelNames, unwrap, walk } from "./doctor-suggest-ast.mjs";

/** 调用的是从 `@easy-enterprise/ui`(含子路径)导入的 useAsyncData(含别名 / 命名空间);宿主自己的分叉不算。 */
function isLibraryUseAsyncData(ctx, call) {
  const { ts } = ctx;
  const callee = call.expression;
  if (ts.isIdentifier(callee)) {
    const info = ctx.imports.get(callee.text);
    return info?.name === "useAsyncData" && isLibraryModule(info.module);
  }
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "useAsyncData" || !ts.isIdentifier(callee.expression)) return false;
  const info = ctx.imports.get(callee.expression.text);
  return info?.name === "*" && isLibraryModule(info.module);
}

// ---------- suggest-cache-key ----------

function cacheKeyReplacement({ ts }, prop) {
  if (ts.isShorthandPropertyAssignment(prop)) return "key: cacheKey";
  return `key: ${prop.initializer.getText()}`;
}

/** `useAsyncData(load, enabled, { cacheKey })` → `{ key }`(只看第三个实参的对象字面量,不碰名为 cacheKeyOf 的函数)。 */
export function detectCacheKey(ctx) {
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isCallExpression(node) || !isLibraryUseAsyncData(ctx, node)) return;
    const options = node.arguments[2];
    if (!options || !ctx.ts.isObjectLiteralExpression(options)) return;
    for (const prop of options.properties) {
      const assigned = ctx.ts.isPropertyAssignment(prop) || ctx.ts.isShorthandPropertyAssignment(prop);
      if (!assigned || propertyNameOf(ctx, prop) !== "cacheKey") continue;
      out.push(
        finding(ctx, "suggest-cache-key", prop, {
          detail: "useAsyncData 的 options.cacheKey 已更名为 options.key",
          fix: "把 cacheKey 改为 key(`@easy-enterprise/ui/data`;给了 key 才启用缓存 + 保留上一帧)。",
          replacement: cacheKeyReplacement(ctx, prop),
        }),
      );
    }
  });
  return out;
}

// ---------- suggest-loader-signal ----------

const LOADER_HOPS = 3;

/** 语句列表里 name 的声明:变量初始化表达式 / 函数声明节点;声明了但没有初始化返回 null,没声明返回 undefined。 */
function declarationIn({ ts }, statements, name) {
  for (const statement of statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return statement;
    if (!ts.isVariableStatement(statement)) continue;
    const decl = statement.declarationList.declarations.find((d) => ts.isIdentifier(d.name) && d.name.text === name);
    if (decl) return decl.initializer ?? null;
  }
  return undefined;
}

function scopeLookup(ctx, scope, name) {
  const shadowed = isFunctionNode(ctx, scope) && scope.parameters.some((p) => ctx.ts.isIdentifier(p.name) && p.name.text === name);
  if (shadowed) return null;
  return scope.statements ? declarationIn(ctx, scope.statements, name) : undefined;
}

/** 标识符 use 在最近的词法作用域里对应的定义(变量初始化表达式 / 函数声明);同名形参遮蔽、找不到都返回 null。 */
function localDefinition(ctx, use) {
  for (let scope = use.parent; scope; scope = scope.parent) {
    const found = scopeLookup(ctx, scope, use.text);
    if (found !== undefined) return found;
  }
  return null;
}

function isFunctionNode({ ts }, node) {
  return ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node);
}

/** 加载函数表达式 → 函数体所在的函数节点;跟 useCallback / 同文件局部变量最多 3 跳,跟不到(如 import 的)返回 null。 */
function resolveLoader(ctx, expr, hops = LOADER_HOPS) {
  const node = unwrap(ctx, expr);
  if (isFunctionNode(ctx, node)) return node;
  if (ctx.ts.isCallExpression(node) && calleeName(ctx, node) === "useCallback" && node.arguments[0]) return resolveLoader(ctx, node.arguments[0], hops);
  if (ctx.ts.isIdentifier(node) && hops > 0) {
    const definition = localDefinition(ctx, node);
    return definition ? resolveLoader(ctx, definition, hops - 1) : null;
  }
  return null;
}

function referencesName(ctx, body, name) {
  const { ts } = ctx;
  return (
    findNode(ts, body, (node) => {
      if (!ts.isIdentifier(node) || node.text !== name) return false;
      const parent = node.parent;
      const propertyName = (ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isPropertyAssignment(parent) && parent.name === node);
      return !propertyName;
    }) !== null
  );
}

/** 函数体里有没有调用(纯同步 mock / 常量加载不算,免得误报)。 */
function callsSomething(ctx, fn) {
  return fn.body ? findNode(ctx.ts, fn.body, (node) => ctx.ts.isCallExpression(node) || ctx.ts.isAwaitExpression(node)) !== null : false;
}

/** 加载函数没有接收 / 使用 `signal`(无形参,或形参在函数体里从未被引用)。 */
function ignoresSignal(ctx, fn) {
  if (!callsSomething(ctx, fn)) return false;
  const first = fn.parameters[0];
  if (!first) return true;
  if (!ctx.ts.isIdentifier(first.name)) return false;
  return !referencesName(ctx, fn.body, first.name.text);
}

/** `useAsyncData` 的加载函数没有把 `signal` 往下传:取消失效,写后重取可能并入写前的在途请求。 */
export function detectLoaderSignal(ctx) {
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isCallExpression(node) || !node.arguments[0] || !isLibraryUseAsyncData(ctx, node)) return;
    const fn = resolveLoader(ctx, node.arguments[0]);
    if (!fn || !ignoresSignal(ctx, fn)) return;
    out.push(
      finding(ctx, "suggest-loader-signal", node.arguments[0], {
        detail: "useAsyncData 的加载函数没有使用 signal,取消不会传到请求",
        fix: "请求函数收 { signal } 时用 `withSignal(fn)` / `withSignalArgs(fn, ...args)`(`@easy-enterprise/ui/data`),或写 `(signal) => api(…, { signal })`;门禁见 easy-ui/require-loader-signal。",
        replacement: "(signal) => api(…, { signal })",
      }),
    );
  });
  return out;
}

// ---------- suggest-async-data-fork ----------

const ASYNC_CACHE_PAIR = ["readAsyncData", "writeAsyncData"];

/** 自己导出 `useAsyncData`、或同时导出 read/writeAsyncData(缓存分叉)且没从库导入同名的文件:库已自带。 */
export function detectAsyncDataFork(ctx) {
  const { exported } = topLevelNames(ctx);
  const cacheFork = ASYNC_CACHE_PAIR.every((name) => exported.has(name));
  const names = ["useAsyncData", ...(cacheFork ? ASYNC_CACHE_PAIR : [])];
  const own = names.filter((name) => exported.has(name) && !importsFromLibrary(ctx, name));
  if (own.length === 0) return [];
  return [
    finding(ctx, "suggest-async-data-fork", exported.get(own[0]), {
      detail: `本地实现了 ${own.join("、")},库的 useAsyncData(缓存 / 取消 / 保留上一帧)已覆盖`,
      fix: "删除本地副本,从 `@easy-enterprise/ui/data` 导入 useAsyncData(及 invalidateAsyncData / replaceAsyncData 等);加载函数改为收 signal。",
      replacement: 'import { useAsyncData } from "@easy-enterprise/ui/data";',
    }),
  ];
}

// ---------- suggest-shell-fork ----------

const SHELL_EXPORTS = ["useShellIdentity", "useIdentityLoader", "useShellNotifications", "useAccountPreference"];
const SHELL_FACTORY = "createEnterpriseShellSession";

/** 自己导出壳身份 / 通知 / 账号偏好 hook(没从库导入同名),或本地定义同名工厂:库的 createEnterpriseShellSession 已覆盖。 */
export function detectShellFork(ctx) {
  const { declared, exported } = topLevelNames(ctx);
  const names = SHELL_EXPORTS.filter((name) => exported.has(name) && !importsFromLibrary(ctx, name));
  if (declared.has(SHELL_FACTORY) && !importsFromLibrary(ctx, SHELL_FACTORY)) names.push(SHELL_FACTORY);
  if (names.length === 0) return [];
  const node = exported.get(names[0]) ?? declared.get(names[0]);
  return [
    finding(ctx, "suggest-shell-fork", node, {
      detail: `本地实现了 ${names.join("、")},库的壳会话工厂已覆盖(身份 / 通知 / 账号偏好 + 加载顺序与失败态)`,
      fix: "删除本地副本,改用 `createEnterpriseShellSession`(`@easy-enterprise/ui/enterprise`),见 docs/enterprise.md。",
      replacement: 'import { createEnterpriseShellSession } from "@easy-enterprise/ui/enterprise";',
    }),
  ];
}
